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
      cap: "C has no separate string type. A string is chars in an array, ending with a zero byte, written `\\0`. This program changes one character, then counts the characters up to the zero byte.",
    },
    {
      pc: 13,
      sp: ["main", 0xffe0],
      frames: [STRING_MAIN("name: not set", "not set", "active")],
      cap: "Startup code calls `main`. `name` needs 4 bytes and gets the slot at 0xfff0; `n` gets 0xffe8. Nothing is stored yet.",
    },
    {
      pc: 14,
      frames: [STRING_MAIN("name: A d a \\0", "not set", "active")],
      cap: "`char name[] = \"Ada\"` stores 4 bytes: A, d, a and the zero byte, at 0xfff0 to 0xfff3. The compiler counted them; the code never says 4. The array is 4 bytes, and the string is 3 characters long.",
    },
    {
      pc: 15,
      frames: [STRING_MAIN("name: A d x \\0", "not set", "active")],
      cap: "`name[2] = 'x'` changes the byte at 0xfff2. The string is now Adx. The zero byte at 0xfff3 is still there.",
    },
    {
      pc: 5,
      sp: ["length", 0xffc8],
      frames: [STRING_MAIN("name: A d x \\0", "not set", "caller"), STRING_LENGTH("not set", "active")],
      arrow: [0xffd0, 0xfff0],
      cap: "`length(name)` passes the address of the first char, 0xfff0, the way `print_scores` got its array. `p` holds it. `const` means `length` promises not to change the chars through `p`.",
    },
    {
      pc: 6,
      frames: [STRING_MAIN("name: A d x \\0", "not set", "caller"), STRING_LENGTH("0", "active")],
      cap: "`i` starts at 0. `p[i]` is the byte at 0xfff0 + 0: A. Not zero, so the loop goes on.",
    },
    {
      pc: 6,
      frames: [STRING_MAIN("name: A d x \\0", "not set", "caller"), STRING_LENGTH("1", "active")],
      cap: "`i` is 1: d, at 0xfff1. Not zero.",
    },
    {
      pc: 6,
      frames: [STRING_MAIN("name: A d x \\0", "not set", "caller"), STRING_LENGTH("2", "active")],
      cap: "`i` is 2: x, at 0xfff2. Not zero.",
    },
    {
      pc: 8,
      frames: [STRING_MAIN("name: A d x \\0", "not set", "caller"), STRING_LENGTH("3", "active")],
      cap: "`i` is 3: the byte at 0xfff3 is zero, so the loop stops. `length` is about to return 3. The zero byte ended the count but wasn't counted.",
    },
    {
      pc: 16,
      sp: ["main", 0xffe0],
      r3: ["3", "return value"],
      frames: [STRING_MAIN("name: A d x \\0", "3", "active"), STRING_LENGTH("3", "ghost")],
      arrow: null,
      cap: "`n` gets 3. Like `print_scores`, `length` only had an address; the zero byte is how it knew where to stop. Without one, it would keep reading past the end of the array.",
    },
    {
      pc: null,
      where: "startup code",
      note: "PC: back in the startup code",
      sp: ["startup", 0x10000],
      frames: [STRING_MAIN("name: A d x \\0", "3", "ghost"), STRING_LENGTH("3", "ghost")],
      arrow: null,
      exit: 3,
      cap: "`main` returns 3. The array needs one byte more than the string's length, for the zero byte.",
    },
  ],
  sessNote: "Inspect the character bytes and step through the loop.",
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
