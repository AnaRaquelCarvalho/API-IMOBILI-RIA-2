const db = require('../db');
const fs = require('fs');
const path = require('path');

function parseImages(images) {
  if (!images) return JSON.stringify([]);
  if (Array.isArray(images)) return JSON.stringify(images);
  try { return JSON.stringify(JSON.parse(images)); } catch (_) { return JSON.stringify([]); }
}

exports.createProperty = (req, res) => {
  const body = req.body || {};
  const required = ['Title', 'Price'];
  for (const f of required) if (body[f] === undefined) return res.status(400).json({ error: `${f} is required` });

  const sql = `INSERT INTO properties (Title, Description, Price, Address, City, State, ZipCode, Country, PropertyType, Bedrooms, Bathrooms, Area, YearBuilt, Status, Images)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  const params = [
    body.Title,
    body.Description || null,
    body.Price,
    body.Address || null,
    body.City || null,
    body.State || null,
    body.ZipCode || null,
    body.Country || null,
    body.PropertyType || null,
    body.Bedrooms || null,
    body.Bathrooms || null,
    body.Area || null,
    body.YearBuilt || null,
    body.Status || null,
    parseImages(body.Images)
  ];

  db.run(sql, params, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    db.get('SELECT * FROM properties WHERE ID = ?', [this.lastID], (err2, row) => {
      if (err2) return res.status(500).json({ error: err2.message });
      if (row) row.Images = JSON.parse(row.Images || '[]');
      res.status(201).json(row);
    });
  });
};

exports.listProperties = (req, res) => {
  const q = req.query || {};
  const filters = [];
  const params = [];
  const filtersParams = [];

  // exact / field filters
  if (q.city) { filters.push('p.City = ?'); filtersParams.push(q.city); }
  if (q.status) { filters.push('p.Status = ?'); filtersParams.push(q.status); }
  if (q.minPrice) { filters.push('p.Price >= ?'); filtersParams.push(Number(q.minPrice)); }
  if (q.maxPrice) { filters.push('p.Price <= ?'); filtersParams.push(Number(q.maxPrice)); }

  const limit = Math.min(100, parseInt(q.limit || 50, 10));
  const offset = Math.max(0, parseInt(q.offset || 0, 10));

  // Use FTS5 when available and when a search term is provided
  if (q.search) {
    const match = q.search.replace(/['"*]/g, ' '); // simple sanitize

    // Check if properties_fts exists; if not, fallback to LIKE-based search
    db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='properties_fts'", (err, row) => {
      if (err) return res.status(500).json({ error: err.message });

      if (row) {
        let whereClause = filters.length ? ('AND ' + filters.join(' AND ')) : '';
        const sql = `SELECT p.* FROM properties p JOIN properties_fts fts ON p.ID = fts.rowid WHERE fts MATCH ? ${whereClause} ORDER BY p.CreatedAt DESC LIMIT ? OFFSET ?`;
        const params = [match, ...filtersParams, limit, offset];
        db.all(sql, params, (err2, rows) => {
          if (err2) return res.status(500).json({ error: err2.message });
          rows = rows.map(r => ({ ...r, Images: JSON.parse(r.Images || '[]') }));
          res.json(rows);
        });
      } else {
        // Fallback: LIKE search across common text fields
        const like = `%${q.search}%`;
        const likeFilters = '(p.Title LIKE ? COLLATE NOCASE OR p.Description LIKE ? COLLATE NOCASE OR p.Address LIKE ? COLLATE NOCASE OR p.City LIKE ? COLLATE NOCASE OR p.State LIKE ? COLLATE NOCASE OR p.Country LIKE ? COLLATE NOCASE OR p.PropertyType LIKE ? COLLATE NOCASE)';
        const whereClause = filters.length ? ('WHERE ' + filters.join(' AND ') + ' AND ' + likeFilters) : ('WHERE ' + likeFilters);
        const sql = `SELECT p.* FROM properties p ${whereClause} ORDER BY p.CreatedAt DESC LIMIT ? OFFSET ?`;
        const paramsAll = [...filtersParams, like, like, like, like, like, like, like, limit, offset];
        db.all(sql, paramsAll, (err3, rows) => {
          if (err3) return res.status(500).json({ error: err3.message });
          rows = rows.map(r => ({ ...r, Images: JSON.parse(r.Images || '[]') }));
          res.json(rows);
        });
      }
    });

    return;
  }

  // fallback to normal filters (no full-text search)
  let where = filters.length ? ('WHERE ' + filters.join(' AND ')) : '';
  const sql = `SELECT * FROM properties ${where} ORDER BY CreatedAt DESC LIMIT ? OFFSET ?`;
  const paramsAll = [...filtersParams, limit, offset];

  db.all(sql, paramsAll, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    rows = rows.map(r => ({ ...r, Images: JSON.parse(r.Images || '[]') }));
    res.json(rows);
  });
};

exports.getPropertyById = (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM properties WHERE ID = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });
    row.Images = JSON.parse(row.Images || '[]');
    res.json(row);
  });
};

exports.updateProperty = (req, res) => {
  const id = req.params.id;
  const body = req.body || {};
  const allowed = ['Title','Description','Price','Address','City','State','ZipCode','Country','PropertyType','Bedrooms','Bathrooms','Area','YearBuilt','Status','Images'];
  const sets = [];
  const params = [];
  for (const key of allowed) {
    if (body[key] !== undefined) {
      if (key === 'Images') sets.push('Images = ?'), params.push(parseImages(body.Images));
      else sets.push(`${key} = ?`), params.push(body[key]);
    }
  }
  if (!sets.length) return res.status(400).json({ error: 'No valid fields to update' });

  // update UpdatedAt to now
  sets.push("UpdatedAt = datetime('now')");

  const sql = `UPDATE properties SET ${sets.join(', ')} WHERE ID = ?`;
  params.push(id);

  db.run(sql, params, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Not found' });
    db.get('SELECT * FROM properties WHERE ID = ?', [id], (err2, row) => {
      if (err2) return res.status(500).json({ error: err2.message });
      row.Images = JSON.parse(row.Images || '[]');
      res.json(row);
    });
  });
};

exports.deleteProperty = (req, res) => {
  const id = req.params.id;
  db.run('DELETE FROM properties WHERE ID = ?', [id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Not found' });
    res.status(204).send();
  });
};

// Upload images for a property (req.files provided by multer)
exports.uploadImages = (req, res) => {
  const id = req.params.id;
  if (!req.files || !req.files.length) return res.status(400).json({ error: 'No files uploaded' });

  const files = req.files.map(f => path.join('/uploads', path.basename(f.path)).replace(/\\/g, '/'));

  db.get('SELECT Images FROM properties WHERE ID = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });
    const existing = JSON.parse(row.Images || '[]');
    const merged = existing.concat(files);
    const sql = `UPDATE properties SET Images = ?, UpdatedAt = datetime('now') WHERE ID = ?`;
    db.run(sql, [JSON.stringify(merged), id], function(err2) {
      if (err2) return res.status(500).json({ error: err2.message });
      db.get('SELECT * FROM properties WHERE ID = ?', [id], (err3, updated) => {
        if (err3) return res.status(500).json({ error: err3.message });
        updated.Images = JSON.parse(updated.Images || '[]');
        res.json(updated);
      });
    });
  });
};
