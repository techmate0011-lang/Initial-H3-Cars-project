const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// --- IMAGE UPLOADS ---
const UPLOAD_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const EXT_BY_TYPE = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) =>
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${EXT_BY_TYPE[file.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 }, // 5 MB each, 10 per request
  fileFilter: (req, file, cb) =>
    EXT_BY_TYPE[file.mimetype]
      ? cb(null, true)
      : cb(new Error('Only JPG, PNG, WEBP or GIF images are allowed.')),
});

// Serve uploaded images publicly
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

const removeUploads = (urls = []) => {
  urls.forEach((u) => {
    if (typeof u === 'string' && u.startsWith('/uploads/')) {
      fs.unlink(path.join(UPLOAD_DIR, path.basename(u)), () => {});
    }
  });
};

// --- CAR HELPERS ---
const FIELDS = ['brand', 'model', 'year', 'location', 'price', 'km', 'images'];
const pick = (obj = {}) =>
  Object.fromEntries(FIELDS.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

// Every car has an `images` array; `image` is always the first one (the cover)
const withImages = (car) => {
  const images = Array.isArray(car.images)
    ? car.images.filter((s) => typeof s === 'string' && s)
    : car.image
      ? [car.image]
      : [];
  return { ...car, images, image: images[0] || '' };
};

// --- MOCK DATABASE ---
let rentalCars = [
  { id: 1, brand: "Toyota", model: "Corolla", year: "2022", location: "Kochi", price: 2500, image: "https://images.unsplash.com/photo-1590362891991-f776e747a588" },
  { id: 2, brand: "Ford", model: "Explorer", year: "2021", location: "Trivandrum", price: 4500, image: "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b" }
].map(withImages);

let secondHandCars = [
  { id: 1, brand: "Honda", model: "Civic", year: "2019", location: "Calicut", km: "45,000", price: 1200000, image: "https://images.unsplash.com/photo-1605816988069-b11383b50717" }
].map(withImages);

const listFor = (type) => (type === 'rental' ? rentalCars : type === 'secondhand' ? secondHandCars : null);
const setList = (type, list) => {
  if (type === 'rental') rentalCars = list;
  else secondHandCars = list;
};

// --- MIDDLEWARE ---
const authenticateAdmin = (req, res, next) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "Access Denied" });
  try {
    jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    res.status(401).json({ error: "Invalid Token" });
  }
};

// --- AUTH ROUTES ---
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (username === process.env.ADMIN_USERNAME && password === process.env.ADMIN_PASSWORD) {
    const token = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1d' });
    res.json({ token });
  } else {
    res.status(401).json({ error: "Invalid credentials" });
  }
});

// --- PUBLIC ROUTES ---

app.get('/', (req, res) => {
  res.json({ status: 'success', message: 'H3 Cars Backend is running!' });
});

app.get('/api/data', (req, res) => {
  res.json({ rentalCars, secondHandCars });
});

// --- ADMIN ROUTES ---
// Upload one or more images from the admin's device. Returns their URLs.
app.post('/api/admin/upload', authenticateAdmin, (req, res) => {
  upload.array('images', 10)(req, res, (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 422;
      const error = err.code === 'LIMIT_FILE_SIZE' ? 'Each image must be 5 MB or smaller.' : err.message;
      return res.status(status).json({ error });
    }
    res.json({ urls: (req.files || []).map((f) => `/uploads/${f.filename}`) });
  });
});

app.post('/api/admin/cars', authenticateAdmin, (req, res) => {
  const { type, car } = req.body;
  const list = listFor(type);
  if (!list) return res.status(422).json({ error: 'Invalid car type.' });
  const newCar = { id: Date.now(), ...withImages(pick(car)) };
  setList(type, [...list, newCar]);
  res.json({ success: true, newCar });
});

app.put('/api/admin/cars/:type/:id', authenticateAdmin, (req, res) => {
  const { type, id } = req.params;
  const list = listFor(type);
  if (!list) return res.status(422).json({ error: 'Invalid car type.' });
  const old = list.find((c) => c.id === parseInt(id));
  if (!old) return res.status(404).json({ error: 'Car not found.' });

  const merged = withImages({ ...old, ...pick(req.body), id: old.id });
  removeUploads(old.images.filter((u) => !merged.images.includes(u))); // photos the admin removed
  setList(type, list.map((c) => (c.id === old.id ? merged : c)));
  res.json({ success: true });
});

app.delete('/api/admin/cars/:type/:id', authenticateAdmin, (req, res) => {
  const { type, id } = req.params;
  const list = listFor(type);
  if (!list) return res.status(422).json({ error: 'Invalid car type.' });
  const old = list.find((c) => c.id === parseInt(id));
  if (old) removeUploads(old.images);
  setList(type, list.filter((c) => c.id !== parseInt(id)));
  res.json({ success: true });
});

app.listen(process.env.PORT || 5000, () => console.log(`Server running`));