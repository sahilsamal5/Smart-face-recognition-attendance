const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Data file paths
const PERSONS_FILE = path.join(__dirname, 'data', 'persons.json');
const ATTENDANCE_FILE = path.join(__dirname, 'data', 'attendance.json');

// Ensure data directory exists
if (!fs.existsSync(path.join(__dirname, 'data'))) {
  fs.mkdirSync(path.join(__dirname, 'data'));
}

// Helper: read JSON file
function readJSON(filePath) {
  try {
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

// Helper: write JSON file
function writeJSON(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

// ==================== PERSONS API ====================

// GET all registered persons
app.get('/api/persons', (req, res) => {
  const persons = readJSON(PERSONS_FILE);
  res.json(persons);
});

// POST register a new person
app.post('/api/persons', (req, res) => {
  const { name, descriptors } = req.body;
  if (!name || !descriptors || !descriptors.length) {
    return res.status(400).json({ error: 'Name and at least one face descriptor are required' });
  }

  const persons = readJSON(PERSONS_FILE);

  // Check if name already exists
  const existing = persons.find(p => p.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    return res.status(409).json({ error: 'A person with this name is already registered' });
  }

  const person = {
    id: uuidv4(),
    name: name.trim(),
    descriptors: descriptors,
    registeredAt: new Date().toISOString()
  };

  persons.push(person);
  writeJSON(PERSONS_FILE, persons);

  res.status(201).json({ message: `${name} registered successfully`, person: { id: person.id, name: person.name } });
});

// DELETE a registered person
app.delete('/api/persons/:id', (req, res) => {
  let persons = readJSON(PERSONS_FILE);
  const index = persons.findIndex(p => p.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ error: 'Person not found' });
  }

  const removed = persons.splice(index, 1)[0];
  writeJSON(PERSONS_FILE, persons);

  res.json({ message: `${removed.name} has been removed` });
});

// ==================== ATTENDANCE API ====================

// POST log attendance
app.post('/api/attendance', (req, res) => {
  const { personId, personName } = req.body;
  if (!personId || !personName) {
    return res.status(400).json({ error: 'personId and personName are required' });
  }

  const attendance = readJSON(ATTENDANCE_FILE);
  const now = new Date();
  const today = now.toISOString().split('T')[0];

  // Check if already marked today
  const alreadyMarked = attendance.find(
    a => a.personId === personId && a.date === today
  );

  if (alreadyMarked) {
    return res.status(200).json({ message: `${personName} already marked present today`, duplicate: true });
  }

  const record = {
    id: uuidv4(),
    personId,
    personName,
    date: today,
    time: now.toLocaleTimeString('en-IN', { hour12: true, hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    timestamp: now.toISOString()
  };

  attendance.push(record);
  writeJSON(ATTENDANCE_FILE, attendance);

  res.status(201).json({ message: `Attendance marked for ${personName}`, record });
});

// GET attendance records
app.get('/api/attendance', (req, res) => {
  const { date } = req.query;
  let attendance = readJSON(ATTENDANCE_FILE);

  if (date) {
    attendance = attendance.filter(a => a.date === date);
  }

  // Sort by most recent first
  attendance.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  res.json(attendance);
});

// GET export attendance as CSV
app.get('/api/attendance/export', (req, res) => {
  const { date } = req.query;
  let attendance = readJSON(ATTENDANCE_FILE);

  if (date) {
    attendance = attendance.filter(a => a.date === date);
  }

  attendance.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const csvHeader = 'S.No,Name,Date,Time,Status\n';
  const csvRows = attendance.map((a, i) =>
    `${i + 1},"${a.personName}",${a.date},${a.time},Present`
  ).join('\n');

  const csv = csvHeader + csvRows;

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=attendance_${date || 'all'}.csv`);
  res.send(csv);
});

// ==================== START SERVER ====================
function startServer(port) {
  const server = app.listen(port, () => {
    console.log(`\n  🚀 Face Recognition Attendance System`);
    console.log(`  ─────────────────────────────────────`);
    console.log(`  Server running at: http://localhost:${port}`);
    console.log(`  Press Ctrl+C to stop\n`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`  ⚠️  Port ${port} is already in use.`);
      const nextPort = port + 1;
      console.log(`  🔄 Trying port ${nextPort}...\n`);
      startServer(nextPort);
    } else {
      console.error('Server error:', err);
      process.exit(1);
    }
  });
}

startServer(PORT);
