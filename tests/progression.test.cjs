const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const source = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
const bootstrap = source.indexOf('\naddTaskBtn.addEventListener("click", addTask);');
assert.ok(bootstrap > 0, "Application initialization boundary must exist");

function load(storage) {
    const node = {};
    const context = vm.createContext({
        document: { querySelector: () => node, querySelectorAll: () => [] },
        localStorage: {
            getItem: (key) => storage.get(key) ?? null,
            setItem: (key, value) => storage.set(key, value)
        },
        crypto: webcrypto
    });
    vm.runInContext(source.slice(0, bootstrap), context);
    // Keep real state loading, task transitions and persistence; replace rendering only.
    vm.runInContext("showToast = () => {}; renderTasks = () => saveState();", context);
    return (code) => vm.runInContext(code, context);
}

function fixture(task) {
    return new Map([["emojiTasks.state.v2", JSON.stringify({
        tasks: [task], xp: 0, lifetimeXp: 0, lifetimeCompleted: 0
    })]]);
}

test("a task earns progression once, including after reload", () => {
    const storage = fixture({ id: "task", text: "Task", completed: false });
    let run = load(storage);
    run('toggleTask("task")');
    assert.equal(run("state.xp"), 10);
    assert.equal(run("state.lifetimeCompleted"), 1);
    run('toggleTask("task")');
    assert.equal(run("state.tasks[0].completed"), false);
    run = load(storage);
    run('toggleTask("task")');
    assert.equal(run("state.tasks[0].completed"), true);
    assert.equal(run("state.xp"), 10);
    assert.equal(run("state.lifetimeXp"), 10);
    assert.equal(run("state.lifetimeCompleted"), 1);
    assert.equal(run("Object.values(state.completionDays).reduce((a,b) => a+b, 0)"), 1);
});

test("completed tasks from existing storage do not earn another reward", () => {
    const storage = fixture({ id: "task", text: "Task", completed: true });
    const run = load(storage);
    run('toggleTask("task"); toggleTask("task")');
    assert.equal(run("state.xp"), 0);
    assert.equal(run("state.lifetimeCompleted"), 0);
});
