const LESSON_RUN = {
  id: "run",
  tab: "Running a program",
  r3: "eax",
  title: "byte_array.c (lesson-0)",
  src: String.raw`int main(void)
{
    unsigned char bytes[4] = {0};
    bytes[1] = 0x2A;
    return bytes[1] == 0x2A ? 0 : 1;
}`,
  codeAddr: [null, 0x1140, 0x114f, 0x115f, 0x1163, 0x1174],
  build: String.raw`cc -g -O0 byte_array.c -o byte_array
./byte_array
echo $?          # 0: the check passed
lldb ./byte_array`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      cap: "The program is a file on disk. Launching it creates a process, p1, with its own working data. The OS loads the stored program, and the CPU starts in the C library's startup code, not in `main`. Startup's own frames sit above 0x10000; everything below is free.",
    },
    {
      pc: 2,
      sp: ["main", 0xfff8],
      frames: [frame("main", "active", [[0xfff8, START]])],
      cap: "Startup code calls `main`. The call stores the return address at 0xfff8, so `main` knows where to go back to when it's done, and SP moves down to that slot. The PC jumps to main's first instruction.",
    },
    {
      pc: 3,
      sp: ["main", 0xfff0],
      frames: [RUN_MAIN("not set yet", "active")],
      cap: "`main` moves SP down one more slot, to 0xfff0, to make room for `bytes`. These two slots are main's frame: where to return to, plus main's local variables. The frame lasts until `main` returns. Line 3 hasn't run yet, so `bytes` has no values.",
    },
    {
      pc: 4,
      frames: [RUN_MAIN("00 00 00 00", "active")],
      cap: "Line 3 runs and the array's four bytes become zero. PC moves to 0x115f, line 4.",
    },
    {
      pc: 5,
      frames: [RUN_MAIN("00 2a 00 00", "active")],
      cap: "Line 4's code is stored at 0x115f. It writes 0x2a to 0xfff1, the second byte of the array. One address for the code, another for the data.",
    },
    {
      r3: "0",
      cap: "Line 5 reads `bytes[1]` back, compares it with 0x2a and leaves 0 in `eax`. `eax` is the register that carries an int return value back to the caller.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      r3: "0",
      frames: [RUN_MAIN("00 2a 00 00", "ghost")],
      exit: 0,
      cap: "`main` returns. SP moves back up past main's slots to 0x10000, and `ret` jumps to the address that was stored at 0xfff8. The startup code hands the 0 to the OS as the exit status. The bytes are still in memory, but nothing owns them now.",
    },
  ],
  sessNote: "Lesson 0. Stop on line 3, before the array is set, then step and read the four bytes after each line.",
  lldb: [
    [
      "breakpoint set --file byte_array.c --line 3",
      "Sets a stop on line 3, before the array is initialized.",
      "Breakpoint 1, on line 3.",
    ],
    [
      "run",
      "Launches the program as a process and runs it until the breakpoint.",
      "Process <id> stopped, with the arrow on line 3. The arrow marks the line about to run.",
    ],
    [
      "register read rip rsp",
      "Shows the program counter (rip) and the stack pointer (rsp).",
      "rip is an address in main's code. rsp is a stack address, nowhere near rip.",
    ],
    [
      MEM4,
      "Reads the array's four bytes, one byte each, in hex.",
      "An address, then four bytes of whatever was left in that memory. They may not be zero yet.",
    ],
    ["next", "Runs line 3.", "The arrow moves to line 4."],
    [MEM4, "Reads the same four bytes again.", "The same address, now 0x00 0x00 0x00 0x00."],
    [
      "disassemble --name main --mixed",
      "Shows each C line with the machine instructions it became.",
      "Line 4 is the instruction that stores $0x2a (on Apple silicon, a mov then a strb). The address beside it is the instruction's own address, not the array's.",
    ],
    [
      "next\n" + MEM4,
      "Runs line 4, then reads the bytes.",
      "Same starting address. Only the second byte changed: 0x00 0x2a 0x00 0x00.",
    ],
    [
      "next",
      "Runs line 5, which returns from main.",
      "You land in the startup code that called main (dyld on a Mac), shown as assembly because there's no C source for it.",
    ],
    ["register read eax", "Shows the register that carried main's return value.", "eax = 0."],
    ["continue", "Lets the process finish.", "Process <id> exited with status = 0."],
  ],
};
