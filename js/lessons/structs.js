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
      cap: "Before main runs, `struct Sensor` is a type definition: the compiler uses it to work out the fields' sizes and offsets. It doesn't create a Sensor object or need a runtime slot for the definition. The `-g` build also records type information for LLDB; that debug information isn't shown in this diagram.",
    },
    {
      pc: 18,
      sp: ["main", 0xfff0],
      frames: [SENSOR_MAIN("sensor: not set yet", "active")],
      cap: "A struct groups named fields into one object. Here `sensor` occupies the eight-byte row at 0xfff0 in main's frame. We'll change its reading directly, then compare passing the struct by value with passing its address.",
    },
    {
      pc: 19,
      frames: [SENSOR_MAIN("1 | pad | 42", "active")],
      cap: "The initializer sets ready to 1 and reading to 42. In this example layout, the row goes from lower to higher addresses: one ready byte, three padding bytes, then a four-byte reading. The padding helps align the int; its contents aren't a field.",
    },
    {
      pc: 20,
      frames: [SENSOR_MAIN("1 | pad | 99", "active")],
      cap: "`sensor.reading = 99` uses the dot to select and change a field of the struct object. The reading is now 99; ready stays 1.",
    },
    {
      pc: 8,
      sp: ["update_copy", 0xffe0],
      frames: [SENSOR_MAIN("1 | pad | 99", "caller"), SENSOR_COPY("1 | pad | 99", "active")],
      cap: "`update_copy(sensor)` passes the struct by value. The parameter `s` is a separate Sensor object initialized from `sensor`; the function can use `s.reading` with a dot. Its fields start with the same values as main's object.",
    },
    {
      pc: 9,
      frames: [SENSOR_MAIN("1 | pad | 99", "caller"), SENSOR_COPY("1 | pad | 100", "active")],
      cap: "`s.reading += 1` changes the copy's reading to 100. Main's `sensor.reading` is still 99, because `s` and `sensor` are different objects.",
    },
    {
      pc: 21,
      sp: ["main", 0xfff0],
      frames: [SENSOR_MAIN("1 | pad | 99", "active"), SENSOR_COPY("1 | pad | 100", "ghost")],
      cap: "The function returns and its copy goes out of scope. Main's object is unchanged. Passing a struct by value is perfectly valid; changes to that copy don't automatically change the caller's object.",
    },
    {
      pc: 13,
      sp: ["update", 0xffe0],
      r3: ["0xfff0", "&sensor"],
      frames: [SENSOR_MAIN("1 | pad | 99", "caller"), SENSOR_UPDATE("active")],
      arrow: [0xffe0, 0xfff0],
      cap: "Now `update(&sensor)` passes the object's address. The pointer `p` holds 0xfff0 and points to main's Sensor. The pointer is passed by value too, but its copied address still points to the original object.",
    },
    {
      pc: 14,
      frames: [SENSOR_MAIN("1 | pad | 100", "caller"), SENSOR_UPDATE("active")],
      cap: "`p->reading` selects a field of the struct pointed to by `p`; it means `(*p).reading`. The function increments the original Sensor's reading to 100. The ready field stays 1.",
    },
    {
      pc: 22,
      sp: ["main", 0xfff0],
      frames: [SENSOR_MAIN("1 | pad | 100", "active"), SENSOR_UPDATE("ghost")],
      arrow: null,
      cap: "After the pointer-based call returns, main sees the change through `sensor.reading`. Passing a pointer is useful when a function needs to modify the caller's object; another option is to return a changed struct and assign it back.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [SENSOR_MAIN("1 | pad | 100", "ghost"), SENSOR_UPDATE("ghost")],
      exit: 100,
      cap: "Main returns 100. This diagram uses a common layout with a four-byte int and three bytes of padding; the exact sizes and padding depend on the build. Compare the dot for an object with the arrow for a pointer to one.",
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
      "Shows the original object, its size and field addresses.",
      "On a typical build, the Sensor is 8 bytes and reading starts 4 bytes after the object address.",
    ],
    [
      "continue\np s\np &s\nup\np &sensor\ndown",
      "Stops in update_copy and compares its parameter's address with the original.",
      "The values match, but the addresses differ: s is a separate object.",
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
