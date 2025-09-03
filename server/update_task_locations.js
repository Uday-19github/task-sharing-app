const fs = require('fs');
const path = require('path');

const tasksFilePath = path.join(__dirname, 'tasks.json');

function updateTaskLocations() {
  try {
    if (!fs.existsSync(tasksFilePath)) {
      console.error('tasks.json file does not exist.');
      return;
    }
    const data = fs.readFileSync(tasksFilePath);
    const tasks = JSON.parse(data);

    let updatedCount = 0;
    tasks.forEach(task => {
      if (!task.location) {
        task.location = { lat: 0, lon: 0 };
        updatedCount++;
      }
    });

    fs.writeFileSync(tasksFilePath, JSON.stringify(tasks, null, 2));
    console.log(`Updated ${updatedCount} tasks with default location.`);
  } catch (err) {
    console.error('Error updating task locations:', err);
  }
}

updateTaskLocations();
