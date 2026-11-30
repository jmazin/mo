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
      cap: "This program asks for space for two Sensors on the heap. We'll follow a successful allocation, initialize both elements, read the second, and free the whole allocation.",
    },
    {
      pc: 10,
      sp: ["main", 0xffe0],
      frames: [HEAP_ARRAY_MAIN("not set", "not set", "active")],
      cap: "Startup calls main. Its frame contains the pointer `sensors` and a separate integer `reading`. The Sensors themselves will live in the allocated space, not in this frame.",
    },
    {
      pc: 12,
      r3: ["0x7000", "malloc result"],
      frames: [HEAP_ARRAY_MAIN("0x7000", "not set", "active")],
      stat: [
        [0x7000, "[0]: unset"],
        [0x7008, "[1]: unset"],
      ],
      arrow: [0xfff0, 0x7000],
      cap: "`malloc(2 * sizeof *sensors)` reserves enough space for two contiguous Sensors. On this example layout each is eight bytes, so the allocation is 16 bytes, starting at 0x7000. The pointer holds the allocation's starting address. Its contents are not initialized yet.",
    },
    {
      pc: 13,
      cap: "The NULL check passes. If allocation failed, `malloc` would return NULL and main would return 1 before accessing or freeing an object.",
    },
    {
      pc: 14,
      stat: [
        [0x7000, "[0]: 1 | pad | 42"],
        [0x7008, "[1]: unset"],
      ],
      cap: "The first assignment initializes element 0. The braces describe a Sensor value: ready is 1 and reading is 42. The second element is still uninitialized.",
    },
    {
      pc: 15,
      stat: [
        [0x7000, "[0]: 1 | pad | 42"],
        [0x7008, "[1]: 0 | pad | 10"],
      ],
      cap: "The second assignment initializes element 1. The heap rows run from lower to higher addresses, top to bottom here; within each Sensor the fields go from lower to higher addresses, left to right. The padding is part of each element's size.",
    },
    {
      pc: 15,
      arrow: [0xfff0, 0x7008],
      cap: "To evaluate `sensors[1]`, C reaches one Sensor past the starting address: `sensors[1]` is equivalent to `*(sensors + 1)`. Adding 1 advances by `sizeof *sensors` bytes, which is eight in this example, to 0x7008. The arrow now shows that computed address; the pointer variable itself still holds 0x7000.",
    },
    {
      pc: 16,
      frames: [HEAP_ARRAY_MAIN("0x7000", "10", "active")],
      arrow: [0xfff0, 0x7000],
      cap: "The field access copies 10 into main's `reading` integer. The pointer still contains the allocation's original address, 0x7000.",
    },
    {
      pc: 17,
      frames: [HEAP_ARRAY_MAIN("dangling", "10", "active")],
      stat: [],
      arrow: null,
      cap: "`free(sensors)` releases the entire allocation, including both elements. `free` requires the original allocation pointer (or NULL): `free(&sensors[1])` would be invalid because that address points inside the allocation. Don't access either element after free.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [HEAP_ARRAY_MAIN("dangling", "10", "ghost")],
      exit: 10,
      cap: "Main returns its independent copy, 10. One allocation held both elements, so one matching `free` released it. The size and field padding shown are illustrative and depend on the build.",
    },
  ],
  sessNote: "Inspect the two elements before freeing the allocation. Addresses and object sizes vary by build.",
  lldb: [
    [
      "breakpoint set --file heap_array.c --line 15\nrun",
      "Stops after both elements have been initialized.",
      "On success, the arrow is on the reading assignment.",
    ],
    [
      "p sensors\np &sensors[0]\np &sensors[1]\np sizeof *sensors",
      "Compares the allocation pointer, element addresses and element size.",
      "sensors and &sensors[0] have the same address. The second element is sizeof *sensors bytes later.",
    ],
    [
      "p sensors[0]\np sensors[1]\np sensors + 1",
      "Inspect both objects and compute the second element's address.",
      "The readings are 42 and 10; sensors + 1 equals &sensors[1].",
    ],
    ["next\np reading", "Copies the second reading into the local integer.", "reading is 10 and execution is at free(sensors)."],
    [
      "next\np reading\ncontinue",
      "Frees the allocation, checks the copy, and finishes.",
      "reading is still 10; the process exits with status 10. Do not access the freed elements.",
    ],
  ],
};
