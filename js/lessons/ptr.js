const LESSON_PTR = {
  id: "ptr",
  tab: "Intro to pointers",
  r3: "rdi",
  title: "pointer.c",
  src: String.raw`void add_one(int x)
{
    x += 1;
}

void add_one_at(int *p)
{
    *p += 1;
}

int main(void)
{
    int n = 1;
    add_one(n);
    add_one_at(&n);
    return n;
}`,
  codeAddr: [
    null,
    0x1130,
    0x1137,
    0x113b,
    null,
    null,
    0x1150,
    0x1158,
    0x1162,
    null,
    null,
    0x1170,
    0x1174,
    0x117b,
    0x1182,
    0x118b,
    0x118e,
  ],
  asm: {
    3: "add [x], 1",
    8: "mov rax, [p] ; add [rax], 1",
    14: "mov edi, [n] ; call",
    15: "lea rdi, [n] ; call",
  },
  build: String.raw`cc -std=c11 -Wall -Wextra -g -O0 pointer.c -o pointer
# The compiler may warn that x is set but not used. It's right: that's the bug.
./pointer
echo $?          # 2: n went up once, not twice
lldb ./pointer`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      cap: "Every variable lives at an address. So far that address has only been a label beside the slot. A pointer is a variable whose value is an address. This program tries to add one to `n` twice: once by passing `n` itself, and once by passing where `n` lives.",
    },
    {
      pc: 13,
      sp: ["main", 0xfff0],
      frames: [PMAIN("not set yet", "active")],
      cap: "Startup code calls `main`. Its frame has the return address at 0xfff8 and `n` at 0xfff0. So the address of `n` is 0xfff0.",
    },
    {
      pc: 14,
      frames: [PMAIN("1", "active")],
      cap: "`n = 1` writes 1 to 0xfff0.",
    },
    {
      pc: 3,
      sp: ["add_one", 0xffe0],
      r3: ["1", "copy of n"],
      frames: [PMAIN("1", "caller"), ADD("1", "active")],
      cap: "`add_one(n)` passes the value of `n`. `mov edi, [n]` copies the 1 into `rdi`, the register that carries a function's first argument (`edi` is its low half). Then `call` stores the return address 0x1182 at 0xffe8, and add_one's `{` stores the 1 in its own slot, `x`, at 0xffe0. `x` is a copy. `add_one` never learns where `n` is.",
    },
    {
      pc: 4,
      frames: [PMAIN("1", "caller"), ADD("2", "active")],
      cap: "`x += 1` compiles to `add [x], 1`: add 1 to the int at 0xffe0. `x` is now 2. `n`, at 0xfff0, is still 1.",
    },
    {
      pc: 15,
      sp: ["main", 0xfff0],
      frames: [PMAIN("1", "active"), ADD("2", "ghost")],
      cap: "`ret` jumps to 0x1182, the start of line 15. add_one's frame is popped, and the 2 went with it. Changing a copy doesn't change the original.",
    },
    {
      r3: ["0xfff0", "&n"],
      cap: "`&n` means the address of `n`. `lea rdi, [n]` (load effective address) puts the address itself, 0xfff0, in `rdi`, not the value stored there. Compare it with the `mov` on line 14, which read the 1 out of the slot.",
    },
    {
      pc: 8,
      sp: ["add_one_at", 0xffe0],
      r3: ["0xfff0", "&n"],
      frames: [PMAIN("1", "caller"), ADDAT("active")],
      arrow: [0xffe0, 0xfff0],
      cap: "`call` stores the return address 0x118b at 0xffe8, the same slot the first call used. add_one_at's `{` stores `rdi` in `p`, at 0xffe0. `int *p` declares `p` as a pointer to an int: its slot holds 0xfff0, the address of `n` in main's frame. The arrow shows what that address points at.",
    },
    {
      pc: 9,
      frames: [PMAIN("2", "caller"), ADDAT("active")],
      cap: "`*p` means the int at the address in `p`. `mov rax, [p]` loads 0xfff0 from p's slot, then `add [rax], 1` adds 1 to the int at 0xfff0. `n` is now 2. `add_one_at` changed main's variable without knowing its name, only its address.",
    },
    {
      pc: 16,
      sp: ["main", 0xfff0],
      frames: [PMAIN("2", "active"), ADDAT("ghost")],
      arrow: null,
      cap: "`ret` jumps to 0x118b, line 16. add_one_at's frame is popped, `p` with it, but the change it made stays: it was in main's frame, which is still alive.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      r3: "—",
      frames: [PMAIN("2", "ghost"), ADDAT("ghost")],
      exit: 2,
      cap: "`return n` puts 2 in `eax`, and the process exits with status 2. `&` gives a variable's address, and `*` follows an address to the variable. A pointer into a frame is only good while that frame lives: once `main` returned, 0xfff0 belonged to no one.",
    },
  ],
  sessNote: "Compare the address of x with the address of n, then look at what p holds.",
  lldb: [
    [
      "breakpoint set --file pointer.c --line 3\nbreakpoint set --file pointer.c --line 8\nrun",
      "Stops inside add_one first, and later inside add_one_at.",
      "The arrow on line 3, inside add_one.",
    ],
    [
      "p x\np &x\nup\np &n",
      "Shows x and where it lives, then moves up to main's frame and shows where n lives.",
      "x = 1. Each address prints with the type int *: a pointer to an int. The two addresses differ: x is a few bytes lower, in add_one's frame.",
    ],
    [
      "continue\np p\np *p",
      "Runs into add_one_at and shows the pointer and what it points at.",
      "p holds the same address &n printed. *p = 1: n is still 1, because add_one only changed its copy.",
    ],
    ["next\np *p", "Runs *p += 1.", "*p = 2."],
    ["up\np n", "Moves up to main's frame.", "n = 2: the same int, reached by name this time."],
    ["continue", "Lets the program finish.", "Process <id> exited with status = 2."],
  ],
};
