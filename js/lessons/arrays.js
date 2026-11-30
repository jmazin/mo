const LESSON_ARRAYS = {
  id: "arrays",
  tab: "Arrays",
  r3: "eax",
  title: "array.c",
  src: String.raw`#include <stdio.h>

void print_scores(const int *scores)
{
    for (int i = 0; i < 3; i++)
        printf("%d\n", scores[i]);
}

int main(void)
{
    int scores[3] = {10, 20, 30};
    scores[1] = 49;
    print_scores(scores);
    int total = scores[0] + scores[1] + scores[2];
    return total;
}`,
  codeAddr: [
    null,
    null,
    null,
    0x1140,
    0x1144,
    0x1150,
    0x1160,
    null,
    null,
    0x1170,
    0x1174,
    0x1180,
    0x1188,
    0x1190,
    0x11a0,
    0x11a4,
  ],
  build: String.raw`cc -std=c11 -Wall -Wextra -g -O0 array.c -o array
./array          # prints 10, 49, 30, each on its own line
echo $?          # 89
lldb ./array`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      cap: "An array is a fixed number of values of one type, stored next to each other. This program makes three ints, changes one, passes the array to a function that prints them, and adds them up.",
    },
    {
      pc: 11,
      sp: ["main", 0xffe0],
      frames: [ARRAY_MAIN("scores[0..1]: not set", "scores[2]: not set", "not set", "active")],
      cap: "Startup code calls `main`. An int is 4 bytes, so `scores` needs 12. The diagram's rows are 8 bytes, so `scores[0]` and `scores[1]` share the row at 0xffe8, and `scores[2]` is in the row above. `total` gets a slot too. Nothing is stored yet.",
    },
    {
      pc: 12,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 20", "[2]: 30", "not set", "active")],
      cap: "Line 11 stores 10, 20 and 30 in order, starting at the lowest address. Indexes start at 0: `scores[0]` is at 0xffe8, `scores[1]` at 0xffec and `scores[2]` at 0xfff0.",
    },
    {
      pc: 13,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "not set", "active")],
      cap: "`scores[1] = 49` changes only the second element. To find it, the CPU takes the start of the array, 0xffe8, and adds 1 × 4 bytes: 0xffec.",
    },
    {
      pc: 5,
      sp: ["print_scores", 0xffc8],
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "not set", "caller"), ARRAY_PRINT("not set", "active")],
      arrow: [0xffd0, 0xffe8],
      cap: "`print_scores(scores)` doesn't copy the array. It passes the address of the first element, 0xffe8, and the parameter `scores` holds that address. `const` means `print_scores` promises not to change the ints through it.",
    },
    {
      pc: 6,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "not set", "caller"), ARRAY_PRINT("0", "active")],
      cap: "The loop starts with `i` at 0. `scores[i]` is the int at 0xffe8 + 0 × 4: 10. `printf` is about to print it.",
    },
    {
      pc: 6,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "not set", "caller"), ARRAY_PRINT("1", "active")],
      print: "10",
      cap: "10 is printed. (`printf` had a frame of its own below this one, already popped; the diagram leaves it out.) `i` is now 1, so `scores[i]` is 49, at 0xffec.",
    },
    {
      pc: 6,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "not set", "caller"), ARRAY_PRINT("2", "active")],
      print: "49",
      cap: "49 is printed. `i` is 2: 30, at 0xfff0.",
    },
    {
      pc: 14,
      sp: ["main", 0xffe0],
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "not set", "active"), ARRAY_PRINT("3", "ghost")],
      arrow: null,
      print: "30",
      cap: "30 is printed, `i` becomes 3, and `i < 3` is false, so the loop ends. `print_scores` returns and its frame is popped. All it ever had was an address, so it can't tell how long the array is. That's why the 3 is written into the loop.",
    },
    {
      pc: 15,
      r3: ["89", "sum"],
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "89", "active"), ARRAY_PRINT("3", "ghost")],
      cap: "Line 14 adds the three elements, 10 + 49 + 30 = 89, and stores 89 in `total`. The valid indexes are 0, 1 and 2. `scores[3]` would read past the end of the array, and C wouldn't stop you.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "89", "ghost"), ARRAY_PRINT("3", "ghost")],
      exit: 89,
      cap: "`main` returns 89 and its frame is popped, array and all. The process exits with status 89.",
    },
  ],
  sessNote: "Inspect the array, then follow its address into the print loop.",
  lldb: [
    [
      "breakpoint set --file array.c --line 12\nbreakpoint set --file array.c --line 6\nrun",
      "Stops after initialization, then at each print call.",
      "The first stop is before scores[1] changes.",
    ],
    [
      "p scores\np sizeof(scores)\np &scores[0]\np &scores[1]\np &scores[2]",
      "Shows the values, size and element addresses.",
      "The values are 10, 20, 30, and the array is 12 bytes. Each address is 4 more than the one before: one int.",
    ],
    [
      "next\np scores\ncontinue\np i\np scores[i]",
      "Changes the second element and enters the first loop iteration.",
      "The array is {10, 49, 30}; i is 0 and scores[i] is 10.",
    ],
    [
      "continue\np i\np scores[i]\ncontinue\np i\np scores[i]",
      "Stops at the next two print calls.",
      "i is 1 with value 49, then 2 with value 30.",
    ],
    [
      "continue",
      "Prints the final value and finishes.",
      "The program prints 10, 49 and 30 on separate lines, then exits with status 89.",
    ],
  ],
};
