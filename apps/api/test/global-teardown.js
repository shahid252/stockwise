module.exports = async function globalTeardown() {
  const child = globalThis.__STOCKWISE_TEST_DB__;
  if (!child || child.exitCode !== null) return;
  await new Promise((resolveExit) => {
    child.once('exit', resolveExit);
    child.kill('SIGTERM');
    setTimeout(() => {
      child.kill('SIGKILL');
      resolveExit();
    }, 10_000).unref();
  });
};
