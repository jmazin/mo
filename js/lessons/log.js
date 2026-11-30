const LESSON_LOG = {
  id: "log",
  tab: "First function",
  r3: "eax",
  title: "log.c",
  src: String.raw`#include <stdio.h>

void log_message(void)
{
    puts("hello from log_message");
}

int main(void)
{
    log_message();
    log_message();
    return 0;
}`,
  codeAddr: [null, null, null, 0x1140, 0x1144, 0x1150, null, null, 0x1160, 0x116f, 0x1174, 0x1179, 0x117b],
  build: String.raw`cc -g -O0 log.c -o log
./log
lldb ./log`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      cap: "The process starts in the C library's startup code, not in `main`. None of our functions has run yet, so the stack below 0x10000 is still free.",
    },
    {
      pc: 9,
      sp: ["main", 0xfff8],
      frames: [frame("main", "active", [[0xfff8, START]])],
      cap: "Startup code calls `main`. The call stores the return address at 0xfff8, so `main` knows where to go back to when it's done, and SP moves down to that slot. The PC jumps to main's first instruction.",
    },
    {
      pc: 10,
      sp: ["main", 0xfff0],
      frames: [LMAIN("active")],
      cap: "main's `{` moves SP down one more slot, to 0xfff0, just as in Running a program. There, that slot held `bytes`. Here `main` has no variables, so the slot is padding: SP has to be a multiple of 16 when a function makes a call, and 0xfff8 isn't. Those two slots are main's whole frame. `main` is about to call `log_message`, which takes no arguments and returns nothing, so this call is only about where execution goes and how it gets back.",
    },
    {
      pc: 5,
      sp: ["log_message", 0xffe0],
      frames: [LMAIN("caller"), LLOG(0x1174, "active")],
      cap: "The `call` instruction stores the return address 0x1174 (the next instruction in `main`, on line 11) at 0xffe8 and jumps to 0x1140, the start of `log_message`. `log_message` moves SP down one more slot, to 0xffe0, and pads it for the same reason: it's about to call `puts`.",
    },
    {
      pc: null,
      where: "inside puts",
      note: "PC: inside puts, in the C library",
      sp: ["puts", 0xffd0],
      frames: [LMAIN("caller"), LLOG(0x1174, "caller"), LPUTS("lib")],
      print: "hello from log_message",
      cap: "`puts` is a function too. Calling it stores another return address, 0x1150 in `log_message`, at 0xffd8, and the PC leaves our program to run C library code. `puts` uses the space below for its own work. Three frames are stacked now.",
    },
    {
      pc: 6,
      sp: ["log_message", 0xffe0],
      frames: [LMAIN("caller"), LLOG(0x1174, "active"), LPUTS("ghost")],
      cap: "`puts` returns to 0x1150 and SP moves back up to 0xffe0. `puts`' frame is popped, but its bytes are still there below SP. We're at the closing brace of `log_message`, which compiles to the same return instructions as a return statement.",
    },
    {
      pc: 11,
      sp: ["main", 0xfff0],
      frames: [LMAIN("active"), LLOG(0x1174, "ghost"), LPUTS("ghost")],
      cap: "`ret` loads the address stored at 0xffe8 into the PC: 0x1174, line 11. SP is back at 0xfff0, exactly where it was before the call.",
    },
    {
      pc: 5,
      sp: ["log_message", 0xffe0],
      frames: [LMAIN("caller"), LLOG(0x1179, "active"), LPUTS("ghost")],
      cap: "Second call: same code at 0x1140, and the frame lands on the same slots, 0xffe8 and 0xffe0. The old return address there is overwritten with 0x1179. That's how one function can be called from anywhere and still get back.",
    },
    {
      pc: null,
      where: "inside puts",
      note: "PC: inside puts, in the C library",
      sp: ["puts", 0xffd0],
      frames: [LMAIN("caller"), LLOG(0x1179, "caller"), LPUTS("lib")],
      print: "hello from log_message",
      cap: "`puts` is called from the same instruction in `log_message` as before, so the return address is the same too: 0x1150, at 0xffd8. Its frame lands on the same slots as last time, and the line prints again.",
    },
    {
      pc: 6,
      sp: ["log_message", 0xffe0],
      frames: [LMAIN("caller"), LLOG(0x1179, "active"), LPUTS("ghost")],
      cap: "`puts` returns to 0x1150, its frame is popped, and we're back at the closing brace of `log_message`.",
    },
    {
      pc: 12,
      sp: ["main", 0xfff0],
      frames: [LMAIN("active"), LLOG(0x1179, "ghost"), LPUTS("ghost")],
      cap: "`ret` loads 0x1179 from 0xffe8: line 12.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      r3: "0",
      frames: [LMAIN("ghost"), LLOG(0x1179, "ghost"), LPUTS("ghost")],
      exit: 0,
      cap: "`return 0` puts 0 in `eax`. main's frame is popped, SP goes back up to 0x10000, and `ret` returns to the startup code. The process exits with status 0.",
    },
  ],
  sessNote:
    "Stop at the first call, step in, and read the return address the call left on the stack. Then compare it with the second call.",
  lldb: [
    ["breakpoint set --file log.c --line 10\nrun", "Stops at the first call, before it happens.", "The arrow on line 10."],
    [
      "register read rip rsp",
      "Shows where you are in the code and the top of the stack.",
      "Note both values so you can compare them after the call.",
    ],
    ["step", "Follows the call into log_message.", "The arrow on line 5, inside log_message."],
    [
      "bt",
      "Lists the chain of calls that got you here.",
      "frame #0 is log_message and frame #1 is main, with the startup code below. The address on frame #1 is the return address: where main will pick up after the call. Note it.",
    ],
    [
      "register read rip rsp",
      "Shows the registers again, now inside the function.",
      "rip is in log_message's code. rsp is lower than before the call.",
    ],
    ["breakpoint set --file log.c --line 5", "Adds a stop inside log_message so the second call stops too.", "Breakpoint 2."],
    [
      "finish\nregister read rip rsp",
      "Runs to the end of log_message and returns to main.",
      "hello from log_message printed and the arrow on line 11. rip is the address frame #1 showed, and rsp is back to its value from before the call.",
    ],
    [
      "continue\nbt",
      "Runs to the second call and shows the chain again.",
      "Same function, same code, but frame #1's address is a few bytes further into main: the return address for the second call.",
    ],
    ["continue", "Lets the program finish.", "A second hello from log_message, then exit status 0."],
  ],
};
