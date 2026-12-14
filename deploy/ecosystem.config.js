module.exports = {
  apps: [{
    name: 'pobeda',
    script: 'src/server.js',
    cwd: '/var/www/pobeda',
    instances: 1,
    autorestart: true,
    watch: false,
    env: {
      NODE_ENV: 'production',
      PORT: 3000,
    },
  }],
};