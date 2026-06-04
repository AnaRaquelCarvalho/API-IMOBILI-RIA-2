

const express = require('express');
const morgan = require('morgan');
const db = require('./db');
const propertiesRouter = require('./routes/properties');

const app = express();
app.use(express.json());
app.use(morgan('dev'));
app.use('/uploads', express.static('uploads'));

app.use('/properties', propertiesRouter);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
