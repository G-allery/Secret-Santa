export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { processDueReveals } = await import('./lib/reveal-scheduler');
    // Run an initial check on server boot and poll every 30s in long-running Node servers
    const globalObj = globalThis as typeof globalThis & {
      __secretSantaSchedulerStarted?: boolean;
    };
    if (!globalObj.__secretSantaSchedulerStarted) {
      globalObj.__secretSantaSchedulerStarted = true;
      setTimeout(() => {
        processDueReveals().catch((err) =>
          console.error('Initial reveal scheduler check failed:', err)
        );
      }, 3000);

      setInterval(() => {
        processDueReveals().catch((err) =>
          console.error('Periodic reveal scheduler check failed:', err)
        );
      }, 30_000).unref();
    }
  }
}
