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
    4: "sub rsp, 8",
    7: "add rsp, 8 ; ret",
    10: "sub rsp, 32",
    14: "add rsp, 32 ; ret",
    17: "sub rsp, 8",
    21: "add rsp, 8 ; ret",
  },
  build: String.raw`cc -std=c11 -Wall -Wextra -g -O0 frames.c -o frames
./frames
echo $?          # 1: the value small returned
lldb ./frames`,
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
      pc: 18,
      sp: ["main", 0xfff0],
      frames: [SMAIN("?", "active")],
      cap: "Startup code calls `main`. The `call` stores the return address at 0xfff8, and main's `{` runs `sub rsp, 8`, making room for `s` at 0xfff0. Those two slots are main's frame: 16 bytes. `s` is a local, so it lives in the frame, and it has no value yet. `main` is about to call `small`.",
    },
    {
      pc: 5,
      sp: ["small", 0xffe0],
      frames: [SMAIN("?", "caller"), SMALL("not set yet", "active")],
      cap: "The `call` stores the return address 0x1189 at 0xffe8 and jumps to `small`. small's opening `{` becomes `sub rsp, 8` (rsp is the SP register). The compiler counted one int, gave it one 8-byte slot, and wrote the 8 into the instruction. SP lands on 0xffe0. A real build rounds these numbers its own way; the LLDB steps below show what yours does.",
    },
    {
      pc: 6,
      frames: [SMAIN("?", "caller"), SMALL("1", "active")],
      cap: "`a = 1` writes 1 to 0xffe0, inside small's frame.",
    },
    {
      pc: 7,
      r3: "1",
      cap: "`return a` copies `a` into `eax`, the register that carries a return value. `small` reaches its closing `}`, which compiled to two instructions, shown beside it: `add rsp, 8` moves SP back up past `a`, then `ret` takes the return address off the stack and jumps to it.",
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
      pc: 11,
      sp: ["big", 0xffc8],
      frames: [SMAIN("1", "caller"), BIG("?", "?", "active")],
      cap: "`big` is called from the same place, so its return address, 0x1192, lands on the same slot, 0xffe8. But big's `{` becomes `sub rsp, 32`: the compiler counted 32 bytes for `buf`. SP drops to 0xffc8, three slots further than it went for `small`. `buf` covers small's old slot and three more.",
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
      cap: "`return sizeof buf` puts 32 in `eax`. The compiler already knew the size of `buf`, the same 32 it wrote into `sub rsp, 32`, so this is just a constant too. Then big's `}`: `add rsp, 32`, then `ret`.",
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
      cap: "`return s` puts 1 in `eax`, main's `}` runs `add rsp, 8` and `ret`, and we're back in the startup code. The process exits with status 1, the value `small` returned. main's frame is popped; `big_size` stays in static data until the process ends.",
    },
  ],
  sessNote:
    "Stop inside each function and compare how far SP moved. Then compare where the global big_size lives with main's local s.",
  lldb: [
    [
      "breakpoint set --file frames.c --line 5\nbreakpoint set --file frames.c --line 11\nrun",
      "Stops inside small first, and later inside big.",
      "The arrow on line 5, inside small.",
    ],
    [
      "register read rsp\np &a",
      "Shows the top of the stack and where a lives.",
      "Two stack addresses within a few bytes of each other.",
    ],
    [
      "disassemble --name small",
      "Shows small's instructions.",
      "On Apple silicon: sub sp, sp, #16 near the top and add sp, sp, #16 before ret. 16, not 8, because SP stays a multiple of 16 there. On x86-64 there's usually no sub at all: a function that calls nothing is allowed to use the bytes just below SP without moving it.",
    ],
    [
      "continue\nregister read rsp\np &buf[0]\np &buf[31]",
      "Runs into big and shows where the array sits.",
      "rsp is lower than it was in small. buf[31] is 31 bytes above buf[0].",
    ],
    [
      "disassemble --name big",
      "Shows big's instructions.",
      "x86-64: sub rsp, 32, room for the 32 bytes of buf. Apple silicon: a bigger number, 64, because big also saves registers in its frame. Either way, more than small.",
    ],
    [
      "finish\nnext\np big_size\np &big_size\np &s",
      "Returns to main, runs the rest of line 19, then compares where the global and the local live.",
      "big_size = 32. Its address is far from the stack, close to the program's own addresses: static data. s is a stack address in main's frame.",
    ],
    ["continue", "Lets the program finish.", "Process <id> exited with status = 1."],
  ],
};
