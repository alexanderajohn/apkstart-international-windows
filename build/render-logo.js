'use strict';
// Retain the original entry point for scripts that invoke it directly.
require('./build-icons');
if (process.versions.electron) require('electron').app.quit();
