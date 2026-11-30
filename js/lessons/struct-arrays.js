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
      cap: "Same `struct Sensor`, but now `main` makes an array of two of them, side by side.",
    },
    {
      pc: 13,
      sp: ["main", 0xffe0],
      frames: [SENSORS_MAIN("not set yet", "not set yet", "active")],
      cap: "Startup code calls `main`. Each Sensor is 8 bytes, so the array takes two slots: `sensors[0]` at 0xffe8 and `sensors[1]` at 0xfff0. Element 0 is at the lower address, so it's drawn lower. Nothing is stored yet.",
    },
    {
      pc: 16,
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 10", "active")],
      cap: "Lines 13 to 15 fill both elements. Each has the same layout as in Structs: `ready`, 3 bytes of padding, then `reading`.",
    },
    {
      pc: 8,
      sp: ["update", 0xffd0],
      r3: ["0xfff0", "&sensors[1]"],
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 10", "caller"), SENSORS_UPDATE("active")],
      arrow: [0xffd0, 0xfff0],
      cap: "`&sensors[1]` is the address of the second element: 0xffe8 + 1 × 8 = 0xfff0. `update` stores it in `p`, the same way it got `&sensor` in Structs.",
    },
    {
      pc: 9,
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 11", "caller"), SENSORS_UPDATE("active")],
      cap: "`p->reading += 1` changes the int at 0xfff0 + 4 from 10 to 11. `sensors[0]` isn't touched.",
    },
    {
      pc: 17,
      sp: ["main", 0xffe0],
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 11", "active"), SENSORS_UPDATE("ghost")],
      arrow: null,
      cap: "`update` returns to 0x1184, and `sensors[1].reading` reads the 11 back.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [SENSORS_MAIN("1 | pad | 42", "0 | pad | 11", "ghost"), SENSORS_UPDATE("ghost")],
      exit: 11,
      cap: "`main` returns 11. An array of structs works like an array of ints; each element is just 8 bytes instead of 4.",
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
      "sizeof(struct Sensor) is 8, and &sensors[1] is 8 bytes past &sensors[0].",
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
