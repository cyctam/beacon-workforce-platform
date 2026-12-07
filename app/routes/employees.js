const { Router } = require('express');
const employeeModel = require('../models/employee');

const router = Router();

// GET /employees
router.get('/', async (req, res) => {
  try {
    const employees = await employeeModel.findAll();
    res.json({ data: employees });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

// GET /employees/:id
router.get('/:id', async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Employee id must be a positive integer' });
  }

  try {
    const employee = await employeeModel.findById(id);
    if (!employee) return res.status(404).json({ error: 'Employee not found' });
    res.json({ data: employee });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

// POST /employee
router.post('/', async (req, res) => {
  const { firstName, lastName, email } = req.body;

  if (!firstName || !lastName || !email) {
    return res.status(400).json({
      error: 'Missing required fields',
      required: ['firstName', 'lastName', 'email'],
    });
  }

  try {
    const employee = await employeeModel.create(req.body);
    res.status(201).json({ data: employee });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Employee with this email already exists' });
    }
    res.status(500).json({ error: 'Failed to create employee' });
  }
});

// PUT /employee/:id
router.put('/:id', async (req, res) => {
  const { id } = req.params;

  if (Object.keys(req.body).length === 0) {
    return res.status(400).json({ error: 'Request body must not be empty' });
  }

  try {
    const employee = await employeeModel.update(parseInt(id, 10), req.body);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json({ data: employee });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Employee with this email already exists' });
    }
    res.status(500).json({ error: 'Failed to update employee' });
  }
});

// DELETE /employee/:id
router.delete('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const deleted = await employeeModel.remove(parseInt(id, 10));
    if (!deleted) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json({ message: 'Employee deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete employee' });
  }
});

module.exports = router;
