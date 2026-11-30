const LESSON_STRUCT_ARRAYS = {
  id: "struct-arrays",
  tab: "Arrays of structs",
  r3: "rdi",
  title: "sensors.c",
  src: String.raw`struct Sensor {
    char ready;
    int reading;
};

void update(struct Sensor *p)
{
    p->reading += 1;
}

int main(void)
{
    struct Sensor sensors[2] = {
        {1, 42}, {0, 10}
    };
    update(&sensors[1]);
    return sensors[1].reading;
}`,
  codeAddr: [
    null,
    null,
    null,
    null,
    null,
    null,
    0x1140,
    0x1144,
    0x114c,
    null,
    null,
    0x1160,
    0x1164,
    null,
    null,
    0x1178,
    0x1184,
    0x1188,
  ],
  build: String.raw`cc -std=c11 -Wall -Wextra -g -O0 sensors.c -o sensors
./sensors
echo $?          # 11
lldb ./sensors`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      cap: "The compiler knows the layout of `struct Sensor`. This time main will create an array containing two Sensor objects, next to each other in memory.",
    },
    {
      pc: 13,
      sp: ["main", 0xffe0],
      frames: [SENSORS_MAIN("not set yet", "not set yet", "active")],
      cap: "Startup calls main. In this example layout, the array occupies two eight-byte rows in its frame. Array elements go from lower to higher addresses: `sensors[0]` starts at 0xffe8 and `sensors[1]` starts at 0xfff0. The stack diagram puts higher addresses above lower ones.",
    },
    {
      pc: 16,
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 10", "active")],
      cap: "The initializer sets ready and reading for both elements. Within each row, values go from low to high addresses: one ready byte, three padding bytes, then a four-byte reading. The second object starts eight bytes after the first, including the first object's padding.",
    },
    {
      pc: 8,
      sp: ["update", 0xffd0],
      r3: ["0xfff0", "&sensors[1]"],
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 10", "caller"), SENSORS_UPDATE("active")],
      arrow: [0xffd0, 0xfff0],
      cap: "`&sensors[1]` is the address of the second Sensor, 0xfff0. The call passes that address to `update`, whose pointer `p` now points at the second element. The function doesn't receive a copy of the array.",
    },
    {
      pc: 9,
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 11", "caller"), SENSORS_UPDATE("active")],
      cap: "`p->reading += 1` changes the second object's reading from 10 to 11. The first object's fields stay 1 and 42: each array element is a separate Sensor.",
    },
    {
      pc: 17,
      sp: ["main", 0xffe0],
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 11", "active"), SENSORS_UPDATE("ghost")],
      arrow: null,
      cap: "The call returns to 0x1184. `sensors[1].reading` names the same field through the array, so main sees 11 and returns it.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 11", "ghost"), SENSORS_UPDATE("ghost")],
      exit: 11,
      cap: "Main returns 11. Array elements are contiguous, and each occupies `sizeof(struct Sensor)` bytes. This example uses eight bytes per Sensor; the actual size and padding depend on the build.",
    },
  ],
  sessNote: "Compare the addresses of the two array elements, then follow the second element into update.",
  lldb: [
    [
      "breakpoint set --file sensors.c --line 16\nbreakpoint set --file sensors.c --line 8\nrun",
      "Stops after initialization, then inside update.",
      "The arrow is on the call in main.",
    ],
    [
      "p sensors\np sizeof(struct Sensor)\np &sensors[0]\np &sensors[1]",
      "Shows both elements, their size and addresses.",
      "The second address is sizeof(struct Sensor) bytes after the first; on a typical build that is 8 bytes.",
    ],
    [
      "continue\np p\np *p",
      "Follows the call and inspects the pointer and target.",
      "p holds the same address as &sensors[1]; its reading is 10.",
    ],
    ["next\np p->reading", "Runs the field update.", "The second reading is 11."],
    [
      "finish\np sensors[0]\np sensors[1]\ncontinue",
      "Returns to main, compares the elements, then finishes.",
      "The first element remains {1, 42}; the second has reading 11. The process exits with status 11.",
    ],
  ],
};
