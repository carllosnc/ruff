const worker = Bun.spawn(["bun", "run", "dev:worker"], {
  stdout: "inherit",
  stderr: "inherit",
  stdin: "inherit",
});

const client = Bun.spawn(["bun", "run", "dev:client"], {
  stdout: "inherit",
  stderr: "inherit",
  stdin: "inherit",
});

const shutdown = () => {
  worker.kill();
  client.kill();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const exitCode = await Promise.race([worker.exited, client.exited]);
worker.kill();
client.kill();
process.exit(exitCode);
