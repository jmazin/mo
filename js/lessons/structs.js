const LESSON_STRUCTS = {
  id: "structs",
  tab: "Structs and memory",
  r3: "rdi",
  title: "sensor.c",
  src: String.raw`struct Sensor {
    char ready;
    int reading;
};

void update_copy(struct Sensor s)
{
    s.reading += 1;
}

void update(struct Sensor *p)
{
    p->reading += 1;
}

int main(void)
{
    struct Sensor sensor = {1, 42};
    sensor.reading = 99;
    update_copy(sensor);
    update(&sensor);
    return sensor.reading;
}`,
  codeAddr: [
    null,
    null,
    null,
    null,
    null,
    null,
    0x1130,
    0x1134,
    0x113c,
    null,
    null,
    0x1140,
    0x1144,
    0x114c,
    null,
    null,
    0x1160,
    0x1164,
    0x116c,
    0x1172,
    0x1180,
    0x118c,
    0x1190,
  ],
  build: String.raw`cc -std=c11 -Wall -Wextra -g -O0 sensor.c -o sensor
./sensor
echo $?          # 100
lldb ./sensor`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      cap: "`struct Sensor` describes a new type: a `char` and an `int` kept together. The description takes no memory by itself. The compiler uses it to work out where each field goes.",
    },
    {
      pc: 18,
      sp: ["main", 0xfff0],
      frames: [SENSOR_MAIN("not set yet", "active")],
      cap: "Startup code calls `main`, and `sensor` gets one 8-byte slot at 0xfff0 in main's frame. Nothing is stored yet.",
    },
    {
      pc: 19,
      frames: [SENSOR_MAIN("1 | pad | 42", "active")],
      cap: "Line 18 fills the slot. `ready` is the byte at 0xfff0, and `reading` is the 4 bytes starting at 0xfff4. The 3 bytes between are padding: the compiler starts an int at an address that's a multiple of 4.",
    },
    {
      pc: 20,
      frames: [SENSOR_MAIN("1 | pad | 99", "active")],
      cap: "`sensor.reading = 99`: the dot picks a field. The compiler turns it into the 4 bytes at 0xfff0 + 4.",
    },
    {
      pc: 8,
      sp: ["update_copy", 0xffe0],
      frames: [SENSOR_MAIN("1 | pad | 99", "caller"), SENSOR_COPY("1 | pad | 99", "active")],
      cap: "`update_copy(sensor)` passes the struct by value, like `add_one(n)` in Intro to pointers. `s` is a new slot in update_copy's frame, at 0xffe0, holding a copy of all 8 bytes.",
    },
    {
      pc: 9,
      frames: [SENSOR_MAIN("1 | pad | 99", "caller"), SENSOR_COPY("1 | pad | 100", "active")],
      cap: "`s.reading += 1` changes the copy, at 0xffe0, to 100. main's `sensor` at 0xfff0 still has 99.",
    },
    {
      pc: 21,
      sp: ["main", 0xfff0],
      frames: [SENSOR_MAIN("1 | pad | 99", "active"), SENSOR_COPY("1 | pad | 100", "ghost")],
      cap: "`update_copy` returns and its frame is popped, the 100 with it. Same as `add_one`: changing a copy doesn't change the original.",
    },
    {
      pc: 13,
      sp: ["update", 0xffe0],
      r3: ["0xfff0", "&sensor"],
      frames: [SENSOR_MAIN("1 | pad | 99", "caller"), SENSOR_UPDATE("active")],
      arrow: [0xffe0, 0xfff0],
      cap: "`update(&sensor)` passes the address instead. 0xfff0 goes in `rdi`, and `update` stores it in `p`.",
    },
    {
      pc: 14,
      frames: [SENSOR_MAIN("1 | pad | 100", "caller"), SENSOR_UPDATE("active")],
      cap: "`p->reading` means the `reading` field of the struct at the address in `p`: the 4 bytes at 0xfff0 + 4. It's short for `(*p).reading`. main's `sensor.reading` becomes 100.",
    },
    {
      pc: 22,
      sp: ["main", 0xfff0],
      frames: [SENSOR_MAIN("1 | pad | 100", "active"), SENSOR_UPDATE("ghost")],
      arrow: null,
      cap: "`update` returns and its frame is popped. The change was made in main's frame, so it stays.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [SENSOR_MAIN("1 | pad | 100", "ghost"), SENSOR_UPDATE("ghost")],
      exit: 100,
      cap: "`main` returns 100. Use a dot on a struct, and an arrow on the address of one.",
    },
  ],
  sessNote: "Compare the copy's address and value with main's object, then follow a pointer back to that original.",
  lldb: [
    [
      "breakpoint set --file sensor.c --line 20\nbreakpoint set --file sensor.c --line 8\nbreakpoint set --file sensor.c --line 13\nrun",
      "Stops before the first call and inside both functions.",
      "The arrow is on update_copy(sensor); sensor.reading is 99.",
    ],
    [
      "p sensor\np sizeof(sensor)\np &sensor\np &sensor.reading",
      "Shows the struct, its size and where reading is.",
      "sizeof(sensor) is 8, and &sensor.reading is 4 bytes past &sensor.",
    ],
    [
      "continue\np s\np &s\nup\np &sensor\ndown",
      "Stops in update_copy and compares its parameter's address with the original.",
      "The values match, but the addresses differ: s is a separate copy.",
    ],
    [
      "next\np s.reading\nup\np sensor.reading\ndown",
      "Increments the copy and checks both frames.",
      "s.reading is 100; main's sensor.reading is still 99.",
    ],
    [
      "continue\np p\np *p\np p->reading",
      "Stops in update and inspects the pointer and target.",
      "p holds the same address as &sensor; p->reading is 99.",
    ],
    [
      "next\np p->reading\nfinish\np sensor.reading\ncontinue",
      "Increments through the pointer, returns to main and finishes.",
      "The original reading is 100; the process exits with status 100.",
    ],
  ],
};
