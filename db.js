const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const dbPath = path.resolve(__dirname, 'database.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) return console.error('Could not open database', err);
  console.log('Connected to SQLite database at', dbPath);
});

const initSql = `
CREATE TABLE IF NOT EXISTS properties (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Title TEXT NOT NULL,
  Description TEXT,
  Price REAL NOT NULL,
  Address TEXT,
  City TEXT,
  State TEXT,
  ZipCode TEXT,
  Country TEXT,
  PropertyType TEXT,
  Bedrooms INTEGER,
  Bathrooms INTEGER,
  Area REAL,
  YearBuilt INTEGER,
  Status TEXT,
  Images TEXT,
  CreatedAt TEXT DEFAULT (datetime('now')),
  UpdatedAt TEXT DEFAULT (datetime('now'))
);

-- Full-text search virtual table (FTS5) for fast searching
CREATE VIRTUAL TABLE IF NOT EXISTS properties_fts USING fts5(
  Title, Description, Address, City, State, Country, PropertyType,
  content='properties', content_rowid='ID'
);

-- Populate FTS index for existing rows (if not already present)
INSERT INTO properties_fts(rowid, Title, Description, Address, City, State, Country, PropertyType)
  SELECT ID, Title, Description, Address, City, State, Country, PropertyType FROM properties
  WHERE NOT EXISTS (SELECT 1 FROM properties_fts WHERE rowid = properties.ID);

-- Triggers to keep FTS index in sync with the properties table
CREATE TRIGGER IF NOT EXISTS properties_ai AFTER INSERT ON properties BEGIN
  INSERT INTO properties_fts(rowid, Title, Description, Address, City, State, Country, PropertyType)
  VALUES (new.ID, new.Title, new.Description, new.Address, new.City, new.State, new.Country, new.PropertyType);
END;

CREATE TRIGGER IF NOT EXISTS properties_ad AFTER DELETE ON properties BEGIN
  INSERT INTO properties_fts(properties_fts, rowid, Title, Description, Address, City, State, Country, PropertyType)
  VALUES('delete', old.ID, old.Title, old.Description, old.Address, old.City, old.State, old.Country, old.PropertyType);
END;

CREATE TRIGGER IF NOT EXISTS properties_au AFTER UPDATE ON properties BEGIN
  INSERT INTO properties_fts(properties_fts, rowid, Title, Description, Address, City, State, Country, PropertyType)
  VALUES('delete', old.ID, old.Title, old.Description, old.Address, old.City, old.State, old.Country, old.PropertyType);
  INSERT INTO properties_fts(rowid, Title, Description, Address, City, State, Country, PropertyType)
  VALUES (new.ID, new.Title, new.Description, new.Address, new.City, new.State, new.Country, new.PropertyType);
END;

-- Indexes for common filters
CREATE INDEX IF NOT EXISTS idx_properties_price ON properties(Price);
CREATE INDEX IF NOT EXISTS idx_properties_city ON properties(City);
`;

db.serialize(() => {
  db.run(initSql, (err) => {
    if (err) return console.error('Failed to create properties table', err);
    console.log('properties table ready');
  });
});

module.exports = db;
