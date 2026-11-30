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
      cap: "So far, our local objects have lived in stack frames. A function's automatic locals exist while that function is active; after it returns, a pointer to one of them no longer points to a live object. What if main needs a Sensor created by another function?",
    },
    {
      cap: "One answer is the heap: `malloc` requests storage that stays allocated until it is freed. The creating function can return the address, and another function can use the object afterward. We'll follow a successful allocation; the code also checks for failure.",
    },
    {
      pc: 19,
      sp: ["main", 0xffe0],
      frames: [HEAP_MAIN("not set", "not set", "active")],
      cap: "Startup calls main. Its frame has a slot for the pointer `s` and a separate slot for the integer `reading`. No Sensor object has been allocated yet.",
    },
    {
      pc: 10,
      sp: ["make_sensor", 0xffd0],
      frames: [HEAP_MAIN("not set", "not set", "caller"), HEAP_MAKE("not set", "active")],
      cap: "`make_sensor()` gets its own frame. Its local `p` is a pointer, not the Sensor itself. The call to `malloc` asks for enough space for the object that `p` points to; `sizeof` does not dereference `p` here.",
    },
    {
      pc: 11,
      r3: ["0x7000", "malloc result"],
      frames: [HEAP_MAIN("not set", "not set", "caller"), HEAP_MAKE("0x7000", "active")],
      stat: [[0x7000, "not initialized"]],
      arrow: [0xffd0, 0x7000],
      cap: "In this run `malloc` succeeds and returns 0x7000, an illustrative heap address. `p` holds that address. The allocated bytes are not initialized yet. If `malloc` returns NULL instead, line 11 returns NULL without accessing the object.",
    },
    {
      pc: 12,
      cap: "The NULL check passes, so execution reaches the field assignments. The heap allocation is separate from the pointer slot in make_sensor's stack frame.",
    },
    {
      pc: 13,
      stat: [[0x7000, "1 | pad | unset"]],
      cap: "`p->ready = 1` writes to the object on the heap. Its reading field has not been initialized yet.",
    },
    {
      pc: 14,
      stat: [[0x7000, "1 | pad | 42"]],
      cap: "`p->reading = 42` initializes the other field. As before, this example layout has padding between ready and reading; the exact layout depends on the build.",
    },
    {
      pc: 20,
      sp: ["main", 0xffe0],
      r3: ["0x7000", "return value"],
      frames: [HEAP_MAIN("0x7000", "not set", "active"), HEAP_MAKE("0x7000", "ghost")],
      arrow: [0xfff0, 0x7000],
      cap: "The function returns the address, which main stores in `s`. The make_sensor frame is gone, including its local pointer `p`, but the allocated Sensor is still alive on the heap. Returning the address of a local Sensor instead would leave a dangling pointer.",
    },
    {
      cap: "This longer lifetime is one reason to use the heap. It is also useful when the amount of storage is known only while the program runs, or when a large object would put too much pressure on the stack. The pointer in main is still a local variable; only the object it points to is on the heap.",
    },
    {
      cap: "A heap allocation isn't always necessary. For a small object used only within one function, a local variable is usually simpler: its lifetime ends automatically when its scope ends. You can also return a struct by value or have the caller provide storage when those designs fit.",
    },
    {
      pc: 21,
      cap: "Main checks `s` for NULL before using it. If allocation failed, it returns 1 instead of dereferencing NULL.",
    },
    {
      pc: 22,
      frames: [HEAP_MAIN("0x7000", "42", "active"), HEAP_MAKE("0x7000", "ghost")],
      cap: "`s->reading` reads 42 from the live Sensor and copies it into main's local integer `reading`.",
    },
    {
      pc: 23,
      frames: [HEAP_MAIN("dangling", "42", "active"), HEAP_MAKE("0x7000", "ghost")],
      stat: [],
      arrow: null,
      cap: "`free(s)` ends the allocation's lifetime. `s` is now dangling and must not be used to access the object. The separate integer `reading` still holds its copy, 42; freeing the allocation does not clear the pointer slot or guarantee the old bytes are erased.",
    },
    {
      cap: "The tradeoff is responsibility: unlike an ordinary local, allocated storage isn't released just because the creating function returns. The program must arrange one `free` when it is done. Forgetting it leaks memory; freeing it twice or accessing it afterward is undefined behavior. Allocation can also fail.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [HEAP_MAIN("dangling", "42", "ghost"), HEAP_MAKE("0x7000", "ghost")],
      exit: 42,
      cap: "Main returns its saved integer and its frame ends. The heap allocation has already been freed. Heap objects can outlive the function that allocated them, but they still need an owner responsible for releasing them.",
    },
  ],
  sessNote: "Follow the successful allocation. Actual addresses vary; do not dereference the pointer after free.",
  lldb: [
    [
      "breakpoint set --file heap_sensor.c --line 11\nbreakpoint set --file heap_sensor.c --line 20\nrun",
      "Stops after malloc, then after make_sensor returns.",
      "At line 11, p contains the result of malloc.",
    ],
    [
      "p p\np &p",
      "Compare the allocated address with the address of the local pointer.",
      "If allocation succeeded, p points to the allocation; &p is in make_sensor's frame. The object is not initialized yet.",
    ],
    [
      "continue\np s\np *s",
      "Returns to main and inspects the Sensor.",
      "On success, s holds the same allocation address and the fields are 1 and 42.",
    ],
    [
      "next\nnext\np reading",
      "Runs the NULL check and copies the field to reading.",
      "On success, reading is 42 and execution is at free(s).",
    ],
    [
      "next\np reading\ncontinue",
      "Frees the Sensor, checks the independent integer, and finishes.",
      "reading is still 42; the process exits with status 42. Do not inspect *s after free.",
    ],
  ],
};
