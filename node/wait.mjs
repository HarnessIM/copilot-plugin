process.argv.splice(2, 0, "wait");
var entry = "./harnessim.mjs";
await import(entry);
