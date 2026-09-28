module.exports = {
  apps: [
    {
      name: "torkk-backend",
      script: "./torkk-backend",
      cwd: "/home/ubuntu/torkk-backend",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "500M",
      env: {
        NODE_ENV: "production"
      }
    }
  ]
};
