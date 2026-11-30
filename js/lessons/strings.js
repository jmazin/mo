const LESSON_STRINGS = {
  id: "strings",
  tab: "Strings and character arrays",
  r3: "rax",
  title: "strings.c",
  src: String.raw`#include <stddef.h>

size_t length(const char *p)
{
    size_t i = 0;
    while (p[i] != '\0')
        i++;
    return i;
}

int main(void)
{
    char name[] = "Ada";
    name[2] = 'x';
    size_t n = length(name);
    return (int)n;
}`,
  codeAddr: [
    null,
    null,
    null,
    0x1140,
    0x1144,
    0x114c,
    0x1154,
    0x115c,
    0x1160,
    null,
    null,
    0x1170,
    0x1174,
    0x117c,
    0x1188,
    0x1190,
    0x1194,
  ],
  build: String.raw`cc -std=c11 -Wall -Wextra -g -O0 strings.c -o strings
./strings
echo $?          # 3
lldb ./strings`,
  steps: [
    {
      pc: null,
      where: "startup code",
      note: "PC: startup code, not our program yet",
      sp: ["startup", 0x10000],
      cap: "A C string is a sequence of characters ending with a zero byte, written `\\0`. We'll create a character array, change one array element, and count its characters without counting the terminator.",
    },
    {
      pc: 13,
      sp: ["main", 0xffe0],
      frames: [STRING_MAIN("name: unset", "unset", "active")],
      cap: "Startup calls main. `name` will be a local character array. The diagram groups it into an eight-byte stack row, but the array itself needs only four bytes in this example.",
    },
    {
      pc: 14,
      frames: [STRING_MAIN("name: A d a | \\0", "unset", "active")],
      cap: '`char name[] = "Ada"` creates an array of four chars: A, d, a and the terminating zero byte. From left to right in this row they occupy 0xfff0 through 0xfff3. The array\'s size is 4; its string length is 3.',
    },
    {
      pc: 15,
      frames: [STRING_MAIN("name: A d x | \\0", "unset", "active")],
      cap: "`name[2] = 'x'` changes the third character at 0xfff2. The array now holds the string Adx. The zero byte remains in place.",
    },
    {
      pc: 5,
      sp: ["length", 0xffc8],
      frames: [STRING_MAIN("name: A d x | \\0", "unset", "caller"), STRING_LENGTH("unset", "active")],
      arrow: [0xffd0, 0xfff0],
      cap: "In `length(name)`, the array expression supplies the address of its first character. The function's pointer parameter `p` receives that address and points into the same array; no string is copied. `const char *p` lets this function read characters through p but not change them through p. It doesn't make main's array immutable.",
    },
    {
      pc: 6,
      frames: [STRING_MAIN("name: A d x | \\0", "unset", "caller"), STRING_LENGTH("0", "active")],
      cap: "The index starts at 0. `p[i]` means the character at `p + i`, so `p[0]` reads A at 0xfff0. It isn't zero, and the loop continues.",
    },
    {
      pc: 6,
      frames: [STRING_MAIN("name: A d x | \\0", "unset", "caller"), STRING_LENGTH("1", "active")],
      cap: "After incrementing i, the loop reads `p[1]`: d at 0xfff1. It's not the terminator, so the loop continues.",
    },
    {
      pc: 6,
      frames: [STRING_MAIN("name: A d x | \\0", "unset", "caller"), STRING_LENGTH("2", "active")],
      cap: "At i = 2, `p[2]` reads x at 0xfff2. That isn't zero either.",
    },
    {
      pc: 8,
      frames: [STRING_MAIN("name: A d x | \\0", "unset", "caller"), STRING_LENGTH("3", "active")],
      cap: "At i = 3, `p[3]` reads the zero byte at 0xfff3, so the loop stops and returns 3. The terminator marks the end but isn't included in the string length.",
    },
    {
      pc: 16,
      sp: ["main", 0xffe0],
      r3: ["3", "return value"],
      frames: [STRING_MAIN("name: A d x | \\0", "3", "active"), STRING_LENGTH("3", "ghost")],
      arrow: null,
      cap: "Main receives 3 in `n`. The array still has four bytes, including its terminator. The function takes a pointer, so it needs a zero byte within the accessible array; otherwise the loop would read past the array and have undefined behavior.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [STRING_MAIN("name: A d x | \\0", "3", "ghost"), STRING_LENGTH("3", "ghost")],
      arrow: null,
      exit: 3,
      cap: "Main returns 3, and its local array goes out of scope. A string's length counts the characters before the zero byte; its array capacity also needs room for that byte.",
    },
  ],
  sessNote: "Inspect the character bytes and step through the loop. The exact addresses vary by build.",
  lldb: [
    [
      "breakpoint set --file strings.c --line 15\nbreakpoint set --file strings.c --line 6\nrun",
      "Stops after the character change, then in the length loop.",
      "The arrow is on the call; name contains Adx followed by a zero byte.",
    ],
    [
      "p name\np sizeof(name)\nmemory read --format x --size 1 --count 4 `&name[0]`",
      "Shows the array, its size and the four bytes.",
      "The size is 4; the bytes are 0x41 0x64 0x78 0x00 (A, d, x, terminator).",
    ],
    ["continue\np i\np p[i]", "Enters length and inspects its first character.", "i is 0 and p[i] is A."],
    ["next\nnext\np i\np p[i]", "Runs one loop iteration and inspects the next character.", "i is 1 and p[i] is d."],
    ["continue\ncontinue\np i\np p[i]", "Continues to the loop check for the terminator.", "At i = 3, p[i] is the zero byte."],
    ["continue", "Finishes the function and the program.", "The process exits with status 3."],
  ],
};
