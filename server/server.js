
require('dotenv').config();

const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const twilio = require('twilio');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const port = 3001;

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;

const client = twilio(accountSid, authToken);

const fs = require('fs');
const path = require('path');

app.use(cors());
app.use(bodyParser.json());


// Separate file paths for clients and task performers
const clientsFilePath = path.join(__dirname, 'clients.json');
const taskPerformersFilePath = path.join(__dirname, 'task_performers.json');
const tasksFilePath = path.join(__dirname, 'tasks.json');

app.get('/task-performers/:id', (req, res) => {
  const performerId = parseInt(req.params.id);
  if (isNaN(performerId)) {
    return res.status(400).json({ error: 'Invalid performer ID' });
  }
  try {
    const data = fs.readFileSync(taskPerformersFilePath);
    const performers = JSON.parse(data);
    const performer = performers.find(p => p.id === performerId);
    if (!performer) {
      return res.status(404).json({ error: 'Task performer not found' });
    }
    // Return only name and phone for privacy
    res.json({ id: performer.id, name: performer.name, phone: performer.phone });
  } catch (err) {
    console.error('Error reading task performers file:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Helper function to read clients from file
function readClientsFromFile() {
  try {
    if (!fs.existsSync(clientsFilePath)) {
      fs.writeFileSync(clientsFilePath, JSON.stringify([]));
    }
    const data = fs.readFileSync(clientsFilePath);
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading clients file:', err);
    return [];
  }
}

// Helper function to write clients to file
function writeClientsToFile(clients) {
  try {
    fs.writeFileSync(clientsFilePath, JSON.stringify(clients, null, 2));
  } catch (err) {
    console.error('Error writing clients file:', err);
  }
}

// Helper function to read task performers from file
function readTaskPerformersFromFile() {
  try {
    if (!fs.existsSync(taskPerformersFilePath)) {
      fs.writeFileSync(taskPerformersFilePath, JSON.stringify([]));
    }
    const data = fs.readFileSync(taskPerformersFilePath);
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading task performers file:', err);
    return [];
  }
}

// Helper function to write task performers to file
function writeTaskPerformersToFile(taskPerformers) {
  try {
    fs.writeFileSync(taskPerformersFilePath, JSON.stringify(taskPerformers, null, 2));
  } catch (err) {
    console.error('Error writing task performers file:', err);
  }
}

// Helper function to read tasks from file
function readTasksFromFile() {
  try {
    if (!fs.existsSync(tasksFilePath)) {
      fs.writeFileSync(tasksFilePath, JSON.stringify([]));
    }
    const data = fs.readFileSync(tasksFilePath);
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading tasks file:', err);
    return [];
  }
}

// Helper function to write tasks to file
function writeTasksToFile(tasks) {
  try {
    fs.writeFileSync(tasksFilePath, JSON.stringify(tasks, null, 2));
  } catch (err) {
    console.error('Error writing tasks file:', err);
  }
}

// Helper function to read all users (clients and task performers) from files
function readUsersFromFile() {
  try {
    const clients = readClientsFromFile();
    const taskPerformers = readTaskPerformersFromFile();
    return clients.concat(taskPerformers);
  } catch (err) {
    console.error('Error reading users:', err);
    return [];
  }
}

// Helper function to write users to the appropriate file based on user id
function writeUsersToFile(users) {
  try {
    // Separate clients and task performers by checking if user exists in clients or task performers list
    const clients = readClientsFromFile();
    const taskPerformers = readTaskPerformersFromFile();

    // Create maps for quick lookup
    const clientIds = new Set(clients.map(user => user.id));
    const taskPerformerIds = new Set(taskPerformers.map(user => user.id));

    // Separate updated users into clients and task performers
    const updatedClients = [];
    const updatedTaskPerformers = [];

    users.forEach(user => {
      if (clientIds.has(user.id)) {
        updatedClients.push(user);
      } else if (taskPerformerIds.has(user.id)) {
        updatedTaskPerformers.push(user);
      } else {
        // If user id not found in either, default to clients (or could log warning)
        updatedClients.push(user);
      }
    });

    // Write updated lists back to files
    writeClientsToFile(updatedClients);
    writeTaskPerformersToFile(updatedTaskPerformers);
  } catch (err) {
    console.error('Error writing users:', err);
  }
}

// Create HTTP server and socket.io server
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
  }
});

// Map to store userId to socketId
const userSockets = new Map();

// Socket.io connection handler
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Listen for user registration of socket with userId
  socket.on('registerUser', (userId) => {
    userSockets.set(userId, socket.id);
    console.log(`User ${userId} registered with socket ${socket.id}`);
  });

  // Listen for user disconnect
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    for (const [userId, sockId] of userSockets.entries()) {
      if (sockId === socket.id) {
        userSockets.delete(userId);
        break;
      }
    }
  });
});

// Function to get distance between two lat/lon points
function getDistanceFromLatLonInKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in km
  return d;
}

function deg2rad(deg) {
  return deg * (Math.PI / 180);
}


app.get('/registered-users', (req, res) => {
  const users = readUsersFromFile();

  const { lat, lon, available } = req.query;

  if (lat && lon) {
    const userLat = parseFloat(lat);
    const userLon = parseFloat(lon);
    const availabilityFilter = available === 'true';

    // Filter users by availability and proximity (within 10 km radius)
    const filteredUsers = users.filter(user => {
      if (!user.location || typeof user.available === 'undefined') {
        return false;
      }
      if (user.available !== availabilityFilter) {
        return false;
      }
      const distance = getDistanceFromLatLonInKm(userLat, userLon, user.location.lat, user.location.lon);
      return distance <= 10; // 10 km radius
    });

    res.json(filteredUsers);
  } else {
    res.json(users);
  }
});



// Endpoint to update user availability status
app.post('/update-availability', (req, res) => {
  const { userId, available } = req.body;
  if (typeof userId === 'undefined' || typeof available === 'undefined') {
    return res.status(400).json({ error: 'userId and available are required' });
  }

  const users = readUsersFromFile();
  const userIndex = users.findIndex(u => u.id === userId);
  if (userIndex === -1) {
    return res.status(404).json({ error: 'User not found' });
  }

  users[userIndex].available = available;
  writeUsersToFile(users);

  res.json({ message: 'Availability updated successfully' });
});

// Endpoint to send SMS notifications (existing)
app.post('/send-notifications', async (req, res) => {
  const { taskText, phoneNumbers } = req.body;

  if (!taskText || !phoneNumbers || !Array.isArray(phoneNumbers)) {
    return res.status(400).json({ error: 'Invalid request body' });
  }

  try {
    const sendMessages = phoneNumbers.map(number => {
      return client.messages.create({
        body: `New task entered: "${taskText}"`,
        from: twilioPhoneNumber,
        to: number
      });
    });

    await Promise.all(sendMessages);

    res.json({ message: 'Notifications sent successfully' });
  } catch (error) {
    console.error('Error sending notifications:', error);
    res.status(500).json({ error: 'Failed to send notifications' });
  }
});

// Endpoint to notify nearby active users via WebSocket when a user opts for a task
app.post('/notify-task-opt', (req, res) => {
  const { userId, taskText, userLat, userLon } = req.body;
  if (typeof userId === 'undefined' || !taskText || typeof userLat === 'undefined' || typeof userLon === 'undefined') {
    return res.status(400).json({ error: 'userId, taskText, userLat, and userLon are required' });
  }

  const users = readUsersFromFile();

  // Find nearby active users within 10 km radius excluding the user who opted
  const nearbyActiveUsers = users.filter(user => {
    if (!user.location || typeof user.available === 'undefined') {
      return false;
    }
    if (user.id === userId) {
      return false;
    }
    if (!user.available) {
      return false;
    }
    const distance = getDistanceFromLatLonInKm(userLat, userLon, user.location.lat, user.location.lon);
    return distance <= 10;
  });

  // Send notification via WebSocket to each nearby active user
  nearbyActiveUsers.forEach(user => {
    const socketId = userSockets.get(user.id);
    if (socketId) {
      io.to(socketId).emit('taskNotification', {
        message: `New task nearby: "${taskText}"`
      });
    }
  });

  res.json({ message: 'Notifications sent to nearby active users' });
});

app.post('/register', (req, res) => {
  const { name, phone, password, role } = req.body;
  if (!name || !phone || !password || !role) {
    return res.status(400).json({ error: 'Name, phone, password, and role are required' });
  }

  if (role !== 'client' && role !== 'task_performer') {
    return res.status(400).json({ error: 'Invalid role' });
  }

  let users, existingUser;
  if (role === 'client') {
    users = readClientsFromFile();
    existingUser = users.find(user => user.phone === phone);
  } else {
    users = readTaskPerformersFromFile();
    existingUser = users.find(user => user.phone === phone);
  }

  if (existingUser) {
    return res.status(409).json({ error: 'Phone number already registered' });
  }

  // Create new user with a simple incremental id
  const newUser = {
    id: users.length > 0 ? users[users.length - 1].id + 1 : 1,
    name,
    phone,
    password, // In production, password should be hashed
    role,
    available: false,
    location: null
  };

  users.push(newUser);

  if (role === 'client') {
    writeClientsToFile(users);
  } else {
    writeTaskPerformersToFile(users);
  }

  res.status(201).json({ message: 'User registered successfully', userId: newUser.id });
});

app.post('/login/client', (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) {
    return res.status(400).json({ error: 'Phone and password are required' });
  }

  const users = readClientsFromFile();
  const user = users.find(u => u.phone === phone && u.password === password);

  if (!user) {
    return res.status(401).json({ error: 'Invalid phone number or password for client' });
  }

  res.json({ message: 'Client login successful', userId: user.id });
});

app.post('/login/task_performer', (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) {
    return res.status(400).json({ error: 'Phone and password are required' });
  }

  const users = readTaskPerformersFromFile();
  const user = users.find(u => u.phone === phone && u.password === password);

  if (!user) {
    return res.status(401).json({ error: 'Invalid phone number or password for task performer' });
  }

  res.json({ message: 'Task performer login successful', userId: user.id });
});

// Endpoint to get client details by phone number
app.get('/clients', (req, res) => {
  const phone = req.query.phone;
  if (!phone) {
    return res.status(400).json({ error: 'Phone query parameter is required' });
  }
  const clients = readClientsFromFile();
  const client = clients.find(c => c.phone === phone);
  if (!client) {
    return res.status(404).json({ error: 'Client not found' });
  }
  res.json(client);
});

// Endpoint to get tasks by clientId
app.get('/client-tasks', (req, res) => {
  const clientId = parseInt(req.query.clientId);
  if (!clientId) {
    return res.status(400).json({ error: 'clientId query parameter is required and must be a number' });
  }
  const tasks = readTasksFromFile();
  const clientTasks = tasks.filter(task => task.clientId === clientId);
  res.json(clientTasks);
});

// Endpoint to create a new task from client request
app.post('/tasks', (req, res) => {
  let { clientId, text, latitude, longitude } = req.body;
  console.log('Received POST /tasks with:', { clientId, text, latitude, longitude });  // Added logging
  if (!clientId || !text) {
    return res.status(400).json({ error: 'clientId and text are required' });
  }

  clientId = Number(clientId);
  latitude = parseFloat(latitude);
  longitude = parseFloat(longitude);

  console.log('Parsed latitude:', latitude, 'Parsed longitude:', longitude); // Added detailed logging

  const tasks = readTasksFromFile();
  const newTask = {
    id: tasks.length > 0 ? tasks[tasks.length - 1].id + 1 : 1,
    clientId,
    text,
    status: 'pending',
    dateRequested: new Date().toISOString(),
    acceptedProvider: null,
    confirmedProvider: null,
    acceptedAt: null,
    location: null,
  };

  if (!isNaN(latitude) && !isNaN(longitude)) {
    newTask.location = { lat: latitude, lon: longitude };
  } else {
    newTask.location = null;
  }

  tasks.push(newTask);
  writeTasksToFile(tasks);

  // Notify all connected task seekers about new task
  userSockets.forEach((socketId, userId) => {
    io.to(socketId).emit('taskNotification', {
      message: `New task available: "${text}"`,
      task: newTask,
    });
  });

  res.status(201).json({ message: 'Task created successfully', task: newTask });
});

// Endpoint to get tasks for task seekers (optionally filtered by userId and role)
app.get('/tasks', (req, res) => {
  const { userId, role } = req.query;
  const tasks = readTasksFromFile();

  // For task seekers (role=provider), return all tasks that are pending or accepted by them
  if (role === 'provider' && userId) {
    const filteredTasks = tasks.filter(task =>
      task.status === 'pending' ||
      task.acceptedProvider == userId ||
      task.confirmedProvider == userId
    );
    return res.json(filteredTasks);
  }

  // Default: return all tasks
  res.json(tasks);
});

// Endpoint to accept a task by task seeker
app.post('/tasks/:id/accept', (req, res) => {
  const taskId = parseInt(req.params.id);
  const { providerId } = req.body;
  if (!taskId || !providerId) {
    return res.status(400).json({ error: 'Task ID and providerId are required' });
  }

  const tasks = readTasksFromFile();
  const taskIndex = tasks.findIndex(t => t.id === taskId);
  if (taskIndex === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const task = tasks[taskIndex];
  if (task.acceptedProvider) {
    return res.status(400).json({ error: 'Task already accepted' });
  }

  task.acceptedProvider = providerId;
  task.status = 'accepted';
  task.acceptedAt = new Date().toISOString();
  writeTasksToFile(tasks);

  // Notify the provider who accepted the task
  const socketId = userSockets.get(providerId);
  if (socketId) {
    io.to(socketId).emit('taskAccepted', {
      message: `You have accepted the task: "${task.text}"`,
      task,
    });
  }

  res.json({ message: 'Task accepted successfully', task });
});

// Endpoint to decline a task by task seeker
app.post('/tasks/:id/decline', (req, res) => {
  const taskId = parseInt(req.params.id);
  const { providerId } = req.body;
  if (!taskId || !providerId) {
    return res.status(400).json({ error: 'Task ID and providerId are required' });
  }

  const tasks = readTasksFromFile();
  const taskIndex = tasks.findIndex(t => t.id === taskId);
  if (taskIndex === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const task = tasks[taskIndex];
  if (task.acceptedProvider !== providerId) {
    return res.status(400).json({ error: 'You have not accepted this task' });
  }

  // Remove acceptedProvider and set status back to pending
  task.acceptedProvider = null;
  task.status = 'pending';
  task.acceptedAt = null;
  writeTasksToFile(tasks);

  // Notify the provider who declined the task
  const socketId = userSockets.get(providerId);
  if (socketId) {
    io.to(socketId).emit('taskDeclined', {
      message: `You have declined the task: "${task.text}"`,
      task,
    });
  }

  res.json({ message: 'Task declined successfully', task });
});

// Endpoint to confirm a task by task seeker
app.post('/tasks/:id/confirm', (req, res) => {
  const taskId = parseInt(req.params.id);
  const { providerId } = req.body;
  if (!taskId || !providerId) {
    return res.status(400).json({ error: 'Task ID and providerId are required' });
  }

  const tasks = readTasksFromFile();
  const taskIndex = tasks.findIndex(t => t.id === taskId);
  if (taskIndex === -1) {
    return res.status(404).json({ error: 'Task not found' });
  }

  const task = tasks[taskIndex];
  if (task.acceptedProvider !== providerId) {
    return res.status(400).json({ error: 'You have not accepted this task' });
  }

  task.confirmedProvider = providerId;
  task.status = 'confirmed';
  writeTasksToFile(tasks);

  // Notify the provider who confirmed the task
  const socketId = userSockets.get(providerId);
  if (socketId) {
    io.to(socketId).emit('taskConfirmed', {
      message: `You have confirmed the task: "${task.text}"`,
      task,
    });
  }

  res.json({ message: 'Task confirmed successfully', task });
});

/* Added endpoint to serve task performers data */
app.get('/task-performers', (req, res) => {
  const taskPerformers = readTaskPerformersFromFile();
  res.json(taskPerformers);
});

// Start the server with socket.io
server.listen(port, () => {
  console.log(`Server with WebSocket running on port ${port}`);
});
