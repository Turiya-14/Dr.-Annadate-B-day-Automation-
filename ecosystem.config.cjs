// pm2 settings — pm2 keeps the app running on the VPS and restarts it if it crashes
// or the server reboots.   Start with:  pm2 start ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: 'birthday-app',
      cwd: './server',
      script: 'src/index.js',
      // MUST stay 1: two copies would each run the 08:00 job and send every wish twice.
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '300M',
      time: true, // add timestamps to the logs
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
