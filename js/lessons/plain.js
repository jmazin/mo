const LESSON_PLAIN = {
  id: "plain",
  tab: "Loop without volatile",
  r3: "flags",
  title: "volatile_memory.c (lesson-volatile), with volatile removed",
  statScope: "any function",
  src: LOOP_SRC("char device_ready = 0;"),
  abbrev: [[" to become 1...", "..."]],
  codeAddr: [null, null, null, null, null, 0x114d, 0x1151, null, null, 0x115d, null, null, null, null, 0x1166, 0x1172, 0x1179],
  build: String.raw`cc -g -O1 volatile_memory.c -o volatile_memory
lldb ./volatile_memory`,
  steps: [
    {
      pc: 7,
      sp: ["main", 0xfff0],
      frames: [LMAIN("active")],
      stat: READY("00"),
      cap: "`device_ready` is a global, so it lives in static data at 0x4021, not in main's frame. That's the same place the `static` `count` lived in lesson 1: static data holds every variable that lasts for the whole run. The difference is who can use it. `count` could only be used inside `next_count`; a global can be used by any function. This build uses `-O1`, so the compiler is allowed to rearrange things.",
    },
    {
      pc: 10,
      print: WAITING,
      cap: "`printf` runs and the message appears. The PC reaches the loop.",
    },
    {
      pc: 10,
      pcAddr: 0x1164,
      r3: "equal to 0",
      cap: "`cmpb` at 0x115d compares the byte at 0x4021 with 0, and they're equal. This is the only time the compiled program reads `device_ready`.",
    },
    {
      pc: null,
      pcAddr: 0x1181,
      where: "no source line",
      note: "PC: 0x1181, compiler-generated, no source line",
      r3: "equal to 0",
      cap: "`je` jumps to 0x1181, an instruction that jumps to itself: `jmp 0x1181`. Nothing in the loop body changes `device_ready`, so the compiler dropped the re-read. LLDB can't even match this instruction to a source line.",
    },
    {
      r3: "equal to 0",
      stat: READY("01"),
      cap: "Ctrl-C in LLDB, then `memory write` sets the byte at 0x4021 to 01. `memory read` confirms 0x01.",
    },
    {
      note: "PC: 0x1181, forever",
      r3: "equal to 0",
      cap: "`continue`: the PC goes back to 0x1181 and keeps jumping to itself. The memory changed, but the code never looks at it again. Ctrl-C, then `process kill`, to stop it.",
    },
  ],
  sessNote: "Built with -O1 and without volatile. Run it, pause it while it waits, and change the byte from the debugger.",
  lldb: [
    ["run", "Starts the program.", "Waiting for device_ready to become 1... and then nothing."],
    [
      "Ctrl-C",
      "Pauses the process.",
      "Process <id> stopped. LLDB may say the address has no source code associated with it: that's the loop the compiler generated.",
    ],
    [
      "disassemble --frame",
      "Shows the instructions for main.",
      "One cmpb against device_ready before the loop, and at the arrow a jmp whose target is its own address.",
    ],
    ["p &device_ready", "Shows where the byte lives.", "An address in static data, nowhere near the stack."],
    [MEM1, "Reads the byte.", "0x00."],
    ["memory write --format x --size 1 `&device_ready` 0x01\n" + MEM1, "Writes 1 into the byte, then reads it back.", "0x01."],
    ["continue", "Resumes the loop.", "It keeps waiting. The loop never reads the byte again. Press Ctrl-C, then process kill."],
  ],
};
