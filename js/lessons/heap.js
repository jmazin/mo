const LESSON_HEAP = {
  id: "heap",
  tab: "Heap and lifetime",
  r3: "rax",
  title: "heap_sensor.c",
  regionName: "heap",
  src: String.raw`#include <stdlib.h>

struct Sensor {
    char ready;
    int reading;
};

struct Sensor *make_sensor(void)
{
    struct Sensor *p = malloc(sizeof *p);
    if (p == NULL) return NULL;
    p->ready = 1;
    p->reading = 42;
    return p;
}

int main(void)
{
    struct Sensor *s = make_sensor();
    if (s == NULL) return 1;
    int reading = s->reading;
    free(s);
    return reading;
}`,
  codeAddr: [
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    0x1140,
    0x1144,
    0x1150,
    0x1158,
    0x1160,
    0x1168,
    0x116c,
    null,
    null,
    0x1170,
    0x1174,
    0x1190,
    0x1198,
    0x11a0,
    0x11a8,
    0x11ac,
  ],
  build: String.raw`cc -std=c11 -Wall -Wextra -g -O0 heap_sensor.c -o heap_sensor
./heap_sensor
echo $?          # 42 if allocation succeeded; 1 if it failed
lldb ./heap_sensor`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      stat: [],
      cap: "So far every variable has lived in a frame or in static data. A frame is popped when its function returns, so `make_sensor` can't hand back the address of a local. Static data outlives every call, but it's laid out before the program runs: one slot per variable, so a `static` Sensor would be the same Sensor on every call. The heap is memory the program asks for while it runs, a new block each time, kept until it's freed.",
    },
    {
      pc: 19,
      sp: ["main", 0xffe0],
      frames: [HEAP_MAIN("not set", "not set", "active")],
      cap: "Startup code calls `main`. Its frame has a slot for the pointer `s` and one for `reading`. No Sensor exists yet.",
    },
    {
      pc: 10,
      sp: ["make_sensor", 0xffd0],
      frames: [HEAP_MAIN("not set", "not set", "caller"), HEAP_MAKE("not set", "active")],
      cap: "`make_sensor` gets a frame with one slot, `p`. `p` will hold the address of a Sensor, not the Sensor itself.",
    },
    {
      pc: 11,
      r3: ["0x7000", "malloc result"],
      frames: [HEAP_MAIN("not set", "not set", "caller"), HEAP_MAKE("0x7000", "active")],
      stat: [[0x7000, "Sensor: not set"]],
      arrow: [0xffd0, 0x7000],
      cap: "`malloc(sizeof *p)` asks for 8 bytes, the size of a Sensor, in the heap: memory that isn't part of any frame. It returns their address, 0x7000, and `p` stores it. The 8 bytes haven't been set. If no memory were left, `malloc` would return NULL, address 0, which line 11 checks for.",
    },
    {
      pc: 12,
      cap: "`p` isn't NULL, so the check passes.",
    },
    {
      pc: 13,
      stat: [[0x7000, "1 | pad | not set"]],
      cap: "`p->ready = 1` writes the byte at 0x7000.",
    },
    {
      pc: 14,
      stat: [[0x7000, "1 | pad | 42"]],
      cap: "`p->reading = 42` writes the 4 bytes at 0x7004. Same layout as a Sensor in a frame.",
    },
    {
      pc: 20,
      sp: ["main", 0xffe0],
      r3: ["0x7000", "return value"],
      frames: [HEAP_MAIN("0x7000", "not set", "active"), HEAP_MAKE("0x7000", "ghost")],
      arrow: [0xfff0, 0x7000],
      cap: "`return p` puts 0x7000 in `rax`, and `main` stores it in `s`. make_sensor's frame is popped, `p` with it, but the Sensor at 0x7000 isn't in any frame, so it's still there.",
    },
    {
      pc: 21,
      cap: "`s` isn't NULL, so `main` goes on.",
    },
    {
      pc: 22,
      frames: [HEAP_MAIN("0x7000", "42", "active"), HEAP_MAKE("0x7000", "ghost")],
      cap: "`s->reading` reads 42 from 0x7004 and copies it into `reading`, in main's frame.",
    },
    {
      pc: 23,
      frames: [HEAP_MAIN("0x7000 (freed)", "42", "active"), HEAP_MAKE("0x7000", "ghost")],
      stat: [],
      arrow: null,
      cap: "`free(s)` hands the 8 bytes back. `s` still holds 0x7000, but nothing lives there now, so `s` must not be used again. Heap memory is only handed back when you call `free`, and you call it exactly once.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [HEAP_MAIN("0x7000 (freed)", "42", "ghost"), HEAP_MAKE("0x7000", "ghost")],
      exit: 42,
      cap: "`main` returns 42 and its frame is popped. The Sensor outlived `make_sensor`, which is what the heap is for, and `main` had to free it.",
    },
  ],
  sessNote: "Follow the Sensor from malloc to free. Don't read *s after free(s).",
  lldb: [
    [
      "breakpoint set --file heap_sensor.c --line 11\nbreakpoint set --file heap_sensor.c --line 20\nrun",
      "Stops after malloc, then after make_sensor returns.",
      "At line 11, p contains the result of malloc.",
    ],
    [
      "p p\np &p",
      "Compares the heap address in p with the address of p itself.",
      "p is a heap address. &p is a stack address, in make_sensor's frame. The two are far apart.",
    ],
    [
      "continue\np s\np *s",
      "Returns to main and inspects the Sensor.",
      "s holds the same heap address p did, and *s shows ready = 1, reading = 42.",
    ],
    [
      "next\nnext\np reading",
      "Runs the NULL check and copies the field to reading.",
      "reading = 42, with the arrow on free(s).",
    ],
    [
      "next\np reading\ncontinue",
      "Frees the Sensor, checks the independent integer, and finishes.",
      "reading is still 42; the process exits with status 42. Do not inspect *s after free.",
    ],
  ],
};
