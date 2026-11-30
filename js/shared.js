/* =====================================================================================
   Demo data
   -------------------------------------------------------------------------------------
   Each demo (tab) is one object:
     id, tab        URL hash and tab label
     r3             name of the third register in the processor box
     title, src     the C file under "The code"; pc counts lines of src
     abbrev         optional [from, to] replacements, for the diagram's listing only, so it fits
     statScope      who can use the static data, shown under its name
     codeAddr       address of each line of src (null for lines with no instructions),
                    shown beside the listing; steps can then leave out pcAddr
     asm            optional { line: 'instructions' } shown beside those lines of the listing
     build          shell commands under "Build and run"
     sessNote, lldb LLDB steps: [command, what it does, what to expect]
     steps          below

   A step lists only what changed since the step before it:
     cap            caption (required); `backticks` mark code: instructions, registers, C
     pc             highlighted line of src, or null when the PC is outside the code shown
     pcAddr         address in the PC register (default: codeAddr[pc - 1]); give it when
                    the PC is partway through a line, e.g. just after a call returns
     where          text in the PC register when pc is null, e.g. 'startup code'
     note           text under the listing
     sp             [label, address] in the SP register; null shows '—'
     frames         stack frames, top (highest address) first: see frame()
     stat           static data rows: [address, label]
     r3             'value' or ['value', 'small label'] in the third register
     print          a line or lines the program prints
     exit           exit status, once the process has ended
     arrow          [from, to]: an arrow from the slot at one address to the slot at another,
                    for a pointer; null removes it
   Carried over from the step before: frames, stat, sp, arrow, and the PC fields (pc, pcAddr,
   where, note). Setting pc clears the other three unless the step gives them too.
   r3 is '—' unless the step gives it.

   Addresses are made up, laid out the way a real -O0 x86-64 build lays them out, but
   without the saved frame pointer, and with each variable in its own 8-byte slot.
   validate() cross-checks them when the page loads and warns in the console.
   ===================================================================================== */

const hex = (a) => "0x" + a.toString(16);
// rows: [address, label], highest address first. kind: active | caller | lib | ghost
const frame = (n, kind, rows) => ({ n, kind, rows });
const START = "return to: startup";

// Lesson 0
const RUN_MAIN = (bytes, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, "bytes: " + bytes],
  ]);

// main for programs whose main has no locals. The empty slot keeps SP a multiple of 16 at each call.
const LMAIN = (kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, "pad"],
  ]);

// First function. log_message pads its frame the same way, for its own call to puts.
const LLOG = (ret, kind) =>
  frame("log_message", kind, [
    [0xffe8, "return to: " + hex(ret)],
    [0xffe0, "pad"],
  ]);
const LPUTS = (kind) =>
  frame("puts", kind, [
    [0xffd8, "return to: 0x1150"],
    [0xffd0, "puts' own data"],
  ]);

// Frame sizes and a global. Neither small nor big calls anything, so neither pads its frame.
const SMAIN = (sv, kind) =>
  frame("main, 16 bytes", kind, [
    [0xfff8, START],
    [0xfff0, "s: " + sv],
  ]);
const SMALL = (a, kind) =>
  frame("small, 16 bytes", kind, [
    [0xffe8, "return to: 0x1189"],
    [0xffe0, "a: " + a],
  ]);
const BIG = (low, top, kind) =>
  frame("big, 40 bytes", kind, [
    [0xffe8, "return to: 0x1192"],
    [0xffe0, "buf[24..31]: " + top],
    [0xffd8, "buf[16..23]: " + low],
    [0xffd0, "buf[8..15]: " + low],
    [0xffc8, "buf[0..7]: " + low],
  ]);
const BIGSIZE = (v) => [[0x4010, "big_size: " + v]];

// Lesson 1. main pads to a multiple of 16; next_count makes no calls, so it doesn't.
// count is left out of next_count's frame when it's static.
const MAINC = (first, second, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, "first: " + first],
    [0xffe8, "second: " + second],
    [0xffe0, "pad"],
  ]);
const NEXT = (ret, kind, count) =>
  frame(
    "next_count(1)",
    kind,
    [
      [0xffd8, "return to: " + hex(ret)],
      [0xffd0, "step: 1"],
    ].concat(count === undefined ? [] : [[0xffc8, "count: " + count]]),
  );
const COUNT = (v) => [[0x401c, "count: " + v]];

// Lesson volatile
const READY = (v) => [[0x4021, "device_ready: " + v]];

// Intro to pointers. Neither add_one nor add_one_at calls anything, so neither pads its frame.
const PMAIN = (n, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, "n: " + n],
  ]);
const ADD = (x, kind) =>
  frame("add_one", kind, [
    [0xffe8, "return to: 0x1182"],
    [0xffe0, "x: " + x],
  ]);
const ADDAT = (kind) =>
  frame("add_one_at", kind, [
    [0xffe8, "return to: 0x118b"],
    [0xffe0, "p: 0xfff0"],
  ]);

// One eight-byte row holds the whole Sensor: ready, 3 bytes of padding, reading.
const SENSOR_MAIN = (value, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, "sensor: " + value],
  ]);
const SENSOR_COPY = (value, kind) =>
  frame("update_copy", kind, [
    [0xffe8, "return to: 0x1180"],
    [0xffe0, "s: " + value],
  ]);
const SENSOR_UPDATE = (kind) =>
  frame("update", kind, [
    [0xffe8, "return to: 0x118c"],
    [0xffe0, "p: 0xfff0"],
  ]);

// Each row holds one Sensor. sensors[0] is at the lower address, so it's the lower row.
const SENSORS_MAIN = (first, second, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, "[1]: " + second],
    [0xffe8, "[0]: " + first],
    [0xffe0, "pad"],
  ]);
const SENSORS_UPDATE = (kind) =>
  frame("update", kind, [
    [0xffd8, "return to: 0x1184"],
    [0xffd0, "p: 0xfff0"],
  ]);

const HEAP_MAIN = (pointer, reading, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, "s: " + pointer],
    [0xffe8, "reading: " + reading],
    [0xffe0, "pad"],
  ]);
const HEAP_MAKE = (pointer, kind) =>
  frame("make_sensor", kind, [
    [0xffd8, "return to: 0x1190"],
    [0xffd0, "p: " + pointer],
  ]);

const HEAP_ARRAY_MAIN = (pointer, reading, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, "sensors: " + pointer],
    [0xffe8, "reading: " + reading],
    [0xffe0, "pad"],
  ]);

const STRING_MAIN = (name, count, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, name],
    [0xffe8, "n: " + count],
    [0xffe0, "pad"],
  ]);
const STRING_LENGTH = (i, kind) =>
  frame("length", kind, [
    [0xffd8, "return to: 0x1190"],
    [0xffd0, "p: 0xfff0"],
    [0xffc8, "i: " + i],
  ]);

// Three four-byte integers occupy twelve bytes across two eight-byte rows here.
const ARRAY_MAIN = (firstTwo, third, total, kind) =>
  frame("main", kind, [
    [0xfff8, START],
    [0xfff0, third],
    [0xffe8, firstTwo],
    [0xffe0, "total: " + total],
  ]);

const ARRAY_PRINT = (i, kind) =>
  frame("print_scores", kind, [
    [0xffd8, "return to: 0x1190"],
    [0xffd0, "scores: 0xffe8"],
    [0xffc8, "i: " + i],
  ]);

const COUNTER_SRC = (decl) => String.raw`#include <stdio.h>

int next_count(int step)
{
    ${decl}

    count += step;
    return count;
}

int main(void)
{
    int first = next_count(1);
    int second = next_count(1);
    printf("%d, %d\n", first, second);
    return 0;
}`;

const LOOP_SRC = (decl) => String.raw`#include <stdio.h>

${decl}

int main(void)
{
    printf("Waiting for device_ready to become 1...\n");


    while (device_ready == 0)
    {
        // Imagine a device changing this byte.
    }

    puts("Ready!");
    return 0;
}`;
const WAITING = "Waiting for device_ready to become 1...";

const MEM4 = "memory read --format x --size 1 --count 4 `&bytes[0]`";
const MEM1 = "memory read --format x --size 1 --count 1 `&device_ready`";
