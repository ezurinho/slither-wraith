  /* ---------------- update keys ---------------- */

  const VERSION = "6.49.0";
  const REPO = "ezurinho/slither-wraith";
  const UPDATE_MS = 6 * 60 * 60 * 1000;
  const UPDATE_KEY = "sl.upd.at";
  const UPDATE_STAGE_KEY = "sl.upd.stage";
  const UPDATE_FAIL_KEY = "sl.upd.failed";
  const UPDATE_LAST_KEY = "sl.upd.last";
  const UPDATE_BOOTSTRAP = Symbol.for("f7a3");
  const BOOT_OK = Symbol.for("f7a4");
  const MAX_STAGE_BYTES = 2000000;

  // Any boot failure must be visible: a silent throw looked like "the script
  // does nothing". The catch paints a small chip with the message.
  try {

  // A verified update saved on an earlier load runs first. If it does not
  // boot, drop it and run this copy. An older staged copy never runs.
  let stagedBoot = false;
  try { stagedBoot = runStagedUpdate(); } catch (_) { stagedBoot = false; }
  if (stagedBoot) return;

  document[GUARD] = 1;
