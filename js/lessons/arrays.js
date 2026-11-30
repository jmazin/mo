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
      cap: "An array holds a fixed number of elements of the same type, stored next to one another. This program creates three integers, changes one, passes the array to a function that prints each value, and adds them.",
    },
    {
      pc: 11,
      sp: ["main", 0xffe0],
      frames: [ARRAY_MAIN("scores[0..1]: unset", "scores[2]: unset", "unset", "active")],
      cap: "Startup calls main. In this example each int occupies four bytes, so the three-element array needs twelve bytes in main's frame. The diagram groups memory into eight-byte rows: two scores fit in the lower row and the third is in the row above it.",
    },
    {
      pc: 12,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 20", "[2]: 30", "unset", "active")],
      cap: "The initializer stores 10, 20 and 30 in order. Indexes start at 0: `scores[0]` is first, `scores[1]` is second, and `scores[2]` is third. The array has three elements, not four.",
    },
    {
      pc: 13,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "unset", "active")],
      cap: "`scores[1] = 49` changes only the second element. In this example the elements start at 0xffe8, 0xffec and 0xfff0. Higher addresses appear higher in the diagram; within a row, the lower address is on the left.",
    },
    {
      pc: 5,
      sp: ["print_scores", 0xffc8],
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "unset", "caller"), ARRAY_PRINT("unset", "active")],
      arrow: [0xffd0, 0xffe8],
      cap: "`print_scores(scores)` passes the address of the first element. The function's parameter is a pointer to the same array, not a copy of all three integers. `const int *` means the function won't change the integers through this pointer.",
    },
    {
      pc: 6,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "unset", "caller"), ARRAY_PRINT("0", "active")],
      cap: "The loop starts at i = 0. `scores[i]` selects the first element, 10. The highlighted `printf` is about to print it, followed by a newline.",
    },
    {
      pc: 6,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "unset", "caller"), ARRAY_PRINT("1", "active")],
      print: "10",
      cap: "After printing 10, the loop increments i to 1. The next `printf` reads the second element, 49. Each call to `printf` briefly has its own library frame; those frames are omitted here.",
    },
    {
      pc: 6,
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "unset", "caller"), ARRAY_PRINT("2", "active")],
      print: "49",
      cap: "After printing 49, i becomes 2. `scores[2]` selects the third element, 30, for the next call.",
    },
    {
      pc: 14,
      sp: ["main", 0xffe0],
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "unset", "active"), ARRAY_PRINT("3", "ghost")],
      arrow: null,
      print: "30",
      cap: "The function prints 30, increments i to 3 and exits the loop. It returns to main; the original array is unchanged. Here the function is written specifically for three elements. A reusable version could also receive the array's length.",
    },
    {
      pc: 15,
      r3: ["89", "sum"],
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "89", "active"), ARRAY_PRINT("3", "ghost")],
      cap: "The addition reads all three elements: 10 + 49 + 30 = 89. Valid indexes are 0, 1 and 2. Accessing `scores[3]` would be out of bounds and have undefined behavior; the loop checks `i < 3` before accessing an element.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [ARRAY_MAIN("[0]: 10 | [1]: 49", "[2]: 30", "89", "ghost"), ARRAY_PRINT("3", "ghost")],
      exit: 89,
      cap: "Main returns 89 and its local array goes out of scope. The four-byte int size and addresses shown are illustrative; array elements are contiguous on every C implementation.",
    },
  ],
  sessNote: "Inspect the array, then follow its address into the print loop. Addresses and int size depend on the build.",
  lldb: [
    [
      "breakpoint set --file array.c --line 12\nbreakpoint set --file array.c --line 6\nrun",
      "Stops after initialization, then at each print call.",
      "The first stop is before scores[1] changes.",
    ],
    [
      "p scores\np sizeof(scores)\np &scores[0]\np &scores[1]\np &scores[2]",
      "Shows the values, size and element addresses.",
      "The addresses increase by sizeof(int); the array is 3 * sizeof(int) bytes.",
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
