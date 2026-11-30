const LESSON_HEAP_ARRAY = {
  id: "heap-array",
  tab: "Arrays on the heap",
  r3: "rax",
  title: "heap_array.c",
  regionName: "heap",
  src: String.raw`#include <stdlib.h>

struct Sensor {
    char ready;
    int reading;
};

int main(void)
{
    struct Sensor *sensors =
        malloc(2 * sizeof *sensors);
    if (sensors == NULL) return 1;
    sensors[0] = (struct Sensor){1, 42};
    sensors[1] = (struct Sensor){0, 10};
    int reading = sensors[1].reading;
    free(sensors);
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
    null,
    0x1150,
    0x1158,
    0x1164,
    0x1170,
    0x1178,
    0x1180,
    0x1184,
  ],
  build: String.raw`cc -std=c11 -Wall -Wextra -g -O0 heap_array.c -o heap_array
./heap_array
echo $?          # 10 if allocation succeeded; 1 if it failed
lldb ./heap_array`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      stat: [],
      cap: "Now the heap holds an array: two Sensors from one `malloc`.",
    },
    {
      pc: 10,
      sp: ["main", 0xffe0],
      frames: [HEAP_ARRAY_MAIN("not set", "not set", "active")],
      cap: "Startup code calls `main`. Its frame has the pointer `sensors` and `reading`. The Sensors will live in the heap, not here.",
    },
    {
      pc: 12,
      r3: ["0x7000", "malloc result"],
      frames: [HEAP_ARRAY_MAIN("0x7000", "not set", "active")],
      stat: [
        [0x7008, "[1]: not set"],
        [0x7000, "[0]: not set"],
      ],
      arrow: [0xfff0, 0x7000],
      cap: "`malloc(2 * sizeof *sensors)` asks for 2 × 8 = 16 bytes and returns 0x7000. `sensors` points at the first Sensor; the second starts at 0x7008. Neither is set yet.",
    },
    {
      pc: 13,
      cap: "`sensors` isn't NULL, so `main` goes on.",
    },
    {
      pc: 14,
      stat: [
        [0x7008, "[1]: not set"],
        [0x7000, "[0]: 1 | pad | 42"],
      ],
      cap: "Line 13 writes a whole Sensor, {1, 42}, into `sensors[0]` at 0x7000.",
    },
    {
      pc: 15,
      stat: [
        [0x7008, "[1]: 0 | pad | 10"],
        [0x7000, "[0]: 1 | pad | 42"],
      ],
      cap: "Line 14 writes {0, 10} into `sensors[1]` at 0x7008.",
    },
    {
      pc: 15,
      arrow: [0xfff0, 0x7008],
      cap: "`sensors[1]` works like `scores[i]` did: start at the address in `sensors`, 0x7000, and add 1 × 8 bytes to get 0x7008. The arrow shows that address. `sensors` itself still holds 0x7000.",
    },
    {
      pc: 16,
      frames: [HEAP_ARRAY_MAIN("0x7000", "10", "active")],
      arrow: [0xfff0, 0x7000],
      cap: "`.reading` picks the int inside that Sensor, 10, and copies it into `reading` in main's frame.",
    },
    {
      pc: 17,
      frames: [HEAP_ARRAY_MAIN("0x7000 (freed)", "10", "active")],
      stat: [],
      arrow: null,
      cap: "`free(sensors)` hands back all 16 bytes at once. It needs the address `malloc` returned, 0x7000, not the address of an element inside.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [HEAP_ARRAY_MAIN("0x7000 (freed)", "10", "ghost")],
      exit: 10,
      cap: "`main` returns 10. One `malloc`, one `free`.",
    },
  ],
  sessNote: "Inspect the two elements, then free them.",
  lldb: [
    [
      "breakpoint set --file heap_array.c --line 15\nrun",
      "Stops after both elements are set.",
      "The arrow on line 15.",
    ],
    [
      "p sensors\np &sensors[0]\np &sensors[1]\np sizeof *sensors",
      "Compares the allocation pointer, element addresses and element size.",
      "sensors and &sensors[0] are the same address. &sensors[1] is 8 bytes later, and sizeof *sensors is 8.",
    ],
    [
      "p sensors[0]\np sensors[1]\np sensors + 1",
      "Shows both elements, and computes the second one's address.",
      "The readings are 42 and 10; sensors + 1 equals &sensors[1].",
    ],
    ["next\np reading", "Copies the second reading into the local integer.", "reading is 10 and execution is at free(sensors)."],
    [
      "next\np reading\ncontinue",
      "Frees the array, checks the copy, and finishes.",
      "reading is still 10, and the process exits with status 10.",
    ],
  ],
};
