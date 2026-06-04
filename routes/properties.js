const express = require('express');
const router = express.Router();
const controller = require('../controllers/propertyController');
const multer = require('multer');
const path = require('path');

const storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, path.join(__dirname, '..', 'uploads')); },
  filename: function (req, file, cb) { cb(null, Date.now() + '-' + file.originalname); }
});
const upload = multer({ storage });

router.post('/', controller.createProperty);
router.get('/', controller.listProperties);
router.get('/:id', controller.getPropertyById);
router.post('/:id/images', upload.array('images', 10), controller.uploadImages);
router.put('/:id', controller.updateProperty);
router.delete('/:id', controller.deleteProperty);

module.exports = router;
