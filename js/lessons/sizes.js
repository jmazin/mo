const LESSON_SIZES = {
  id: "sizes",
  tab: "Frame sizes and a global",
  r3: "eax",
  title: "frames.c",
  statScope: "any function",
  src: String.raw`int big_size;

int small(void)
{
    int a = 1;
    return a;
}

int big(void)
{
    char buf[32] = {0};
    buf[31] = 2;
    return sizeof buf;
}

int main(void)
{
    int s = small();
    big_size = big();
    return s;
}`,
  codeAddr: [
    null,
    null,
    null,
    0x1130,
    0x1134,
    0x113b,
    0x113e,
    null,
    null,
    0x1150,
    0x1154,
    0x1164,
    0x1169,
    0x116e,
    null,
    null,
    0x1180,
    0x1184,
    0x118d,
    0x1198,
    0x119b,
  ],
  asm: {
    4: "SP down 8",
    7: "SP up 8, ret",
    10: "SP down 32",
    14: "SP up 32, ret",
    17: "SP down 8",
    21: "SP up 8, ret",
  },
  build: String.raw`clang -std=c11 -Wall -Wextra -g -O0 frames.c -o frames
./frames
echo $?          # 1: the value small returned
gdb ./frames`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      stat: BIGSIZE(0),
      cap: "The process starts in the C library's startup code, not in `main`. Static data is already set up: `big_size` is a global, so it has a slot at 0x4010, set to 0, before any of our code runs. It will stay there for the whole run. Everything on the stack below 0x10000 is still free.",
    },
    {
      pc: 17,
      sp: ["main", 0xfff8],
      frames: [frame("main", "active", [[0xfff8, START]])],
      cap: "Startup code calls `main`. The `call` stores the return address at 0xfff8, and SP moves down to that slot. The PC is on main's `{`.",
    },
    {
      pc: 18,
      sp: ["main", 0xfff0],
      frames: [SMAIN("?", "active")],
      cap: "main's `{` moves SP down 8 bytes, making room for `s` at 0xfff0. Those two slots are main's frame: 16 bytes. `s` has no value yet. `main` is about to call `small`.",
    },
    {
      pc: 4,
      sp: ["small", 0xffe8],
      frames: [SMAIN("?", "caller"), frame("small", "active", [[0xffe8, "return to: 0x1189"]])],
      cap: "The `call` stores the return address 0x1189 at 0xffe8 and jumps to `small`. SP is on that slot, and the PC is on small's `{`.",
    },
    {
      pc: 5,
      sp: ["small", 0xffe0],
      frames: [SMAIN("?", "caller"), SMALL("not set yet", "active")],
      cap: "small's `{` moves SP down 8 bytes, to 0xffe0: one slot for `a`. The compiler counted one int, gave it one 8-byte slot, and built that 8 into small's code before the program ever ran. A real build rounds these numbers its own way; the GDB steps below show what yours does.",
    },
    {
      pc: 6,
      frames: [SMAIN("?", "caller"), SMALL("1", "active")],
      cap: "`a = 1` writes 1 to 0xffe0, inside small's frame.",
    },
    {
      pc: 7,
      r3: "1",
      cap: "`return a` copies `a` into `eax`, the register that carries a return value. `small` reaches its closing `}`, which does two things, shown beside it: it moves SP back up 8, past `a`, then `ret` takes the return address off the stack and jumps to it.",
    },
    {
      pc: 18,
      pcAddr: 0x1189,
      sp: ["main", 0xfff0],
      r3: ["1", "return value"],
      frames: [SMAIN("?", "active"), SMALL("1", "ghost")],
      cap: "Both ran. SP is back at 0xfff0, and the PC is at 0x1189, partway through line 18. small's frame is popped. The 1 it returned is in `eax`, but not yet in any variable.",
    },
    {
      pc: 19,
      frames: [SMAIN("1", "active"), SMALL("1", "ghost")],
      cap: "The rest of line 18 copies `eax` into `s`, at 0xfff0. The value now lives in main's frame, and it lasts as long as `main` does. The old slot of `a` at 0xffe0 still holds a 1, but nothing owns it now.",
    },
    {
      pc: 10,
      sp: ["big", 0xffe8],
      frames: [SMAIN("1", "caller"), frame("big", "active", [[0xffe8, "return to: 0x1192"]])],
      cap: "`big` is called from the same place, so its return address, 0x1192, lands on the same slot, 0xffe8. The PC is on big's `{`.",
    },
    {
      pc: 11,
      sp: ["big", 0xffc8],
      frames: [SMAIN("1", "caller"), BIG("?", "?", "active")],
      cap: "big's `{` moves SP down 32 in one move, to 0xffc8: the compiler counted 32 bytes for `buf`. That's three slots further than `small` went, and `buf` covers small's old slot and three more. Line 11 hasn't run, so none of `buf` is set yet: SP moves once for the whole frame, not once per variable.",
    },
    {
      pc: 12,
      frames: [SMAIN("1", "caller"), BIG("0…0", "0…0", "active")],
      cap: "Line 11 sets all 32 bytes of `buf` to zero, from 0xffc8 up to 0xffe7. `buf[0]` is at the lowest address, 0xffc8.",
    },
    {
      pc: 13,
      frames: [SMAIN("1", "caller"), BIG("0…0", "0…0 02", "active")],
      cap: "`buf[31] = 2` writes the array's last byte, at 0xffe7, the top of `buf`.",
    },
    {
      pc: 14,
      r3: ["32", "sizeof buf"],
      cap: "`return sizeof buf` puts 32 in `eax`. The compiler already knew the size of `buf`, the same 32 it built into big's `{`, so this is just a constant too. Then big's `}` moves SP up 32 and runs `ret`.",
    },
    {
      pc: 19,
      pcAddr: 0x1192,
      sp: ["main", 0xfff0],
      r3: ["32", "return value"],
      frames: [SMAIN("1", "active"), BIG("0…0", "0…0 02", "ghost")],
      cap: "SP is back at 0xfff0, exactly where `small` left it. Each function undid its own number, 8 for `small` and 32 for `big`. The PC is at 0x1192, partway through line 19, with 32 in `eax`.",
    },
    {
      pc: 20,
      stat: BIGSIZE(32),
      cap: "The rest of line 19 stores `eax` into `big_size`. That store doesn't touch the stack: it goes to 0x4010 in static data. Any function could read `big_size` now, and it keeps its value after `big` returns, and after `main` returns too, until the process ends. `s`, in main's frame, lasts only as long as `main`.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      r3: "1",
      frames: [SMAIN("1", "ghost"), BIG("0…0", "0…0 02", "ghost")],
      exit: 1,
      cap: "`return s` puts 1 in `eax`, main's `}` moves SP up 8 and runs `ret`, and we're back in the startup code. The process exits with status 1, the value `small` returned. main's frame is popped; `big_size` stays in static data until the process ends.",
    },
  ],
  sessNote:
    "Stop inside each function and compare how far SP moved. Then compare where the global big_size lives with main's local s.",
  gdb: [
    ["break frames.c:5\nbreak frames.c:11\nrun", "Stops inside small first, and later inside big.", "Breakpoint 1, small () at frames.c:5."],
    ["info registers rsp\np &a", "Shows the top of the stack and where a lives.", "Two stack addresses. &a is 4 bytes below rsp: small never moved rsp."],
    ["disassemble small", "Shows small's instructions.", "push %rbp and mov %rsp,%rbp, but no sub. A function that calls nothing is allowed to use the bytes just below SP without moving it. The diagram moves SP anyway, so the frame is easy to see."],
    ["continue\ninfo registers rsp\np &buf[0]\np &buf[31]", "Runs into big and shows where the array sits.", "rsp is lower than it was in small. buf[31] is 31 bytes above buf[0]. GDB also prints \"\" after each: it treats a char address as the start of a string."],
    ["disassemble big", "Shows big's instructions.", "sub $0x20,%rsp near the top (0x20 is 32: room for buf) and add $0x20,%rsp just before ret. The compiler built the 32 into the code."],
    ["finish\nnext\np big_size\np &big_size\np &s", "Returns to main, runs the rest of line 19, then compares where the global and the local live.", "Value returned is 32. big_size is 32, at an address that starts 0x5555…, near the program's code: static data. &s starts 0x7fff…: the stack."],
    ["continue", "Lets the program finish.", "exited with code 01: the 1 that small returned."],
  ],
};
