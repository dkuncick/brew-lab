// Sled of the power box: one plate that carries every part behind the front panel (box.scad).
// Seen from behind, left to right: four WAGO 221-415 connectors (L, N, +5 V, GND from the top),
// ESP32 above the 5 V supply, SSR HEAT and SSR COOL, each above its driver board.
// Coordinates are those of box.scad. 25 mm are kept free in front of every screw terminal.
//
// ESP32: 38-pin board, upside down in three snap clips, header pins facing out, USB-C at the top.
// Board 51 x 25 x 1.6 and the 3.2 mm height of module and USB-C connector are taken from the
// vendor drawing, not measured. Clip positions were adjusted on a printed part.
include <box.scad>
part = "none";
sled = "print";   // print | fitted (box coordinates) | none

m4_d = 5.25; m4_l = 6;                 // M4 heat-set insert
m2_d = 2.85; m2_l = 3;                 // M2 heat-set insert
term_clear = 25;
sled_top = 155;
sled_x = [t + 2, OW - t - 2];

// Solid-state relay, 44.18 x 57 body, M4 screws 47.9 apart
ssr = [44.18, 57];  ssr_hole_dz = 47.9;  ssr_so = 6;
ssr_x = [sled_x[0] + 2, sled_x[0] + 2 + ssr[0] + 4];
// Driver board XY-MOS, 34.22 x 17.14, M2 screws 13.28 apart
mos = [34.22, 17.14];  mos_hole_dz = 13.28;  mos_hole_in = 1.8;  mos_so = 5;
mos_x = [for (x = ssr_x) x + ssr[0] / 2 - mos[0] / 2];
mos_z = sled_z0 + term_clear;
ssr_z = mos_z + mos[1] + term_clear;
// WAGO 221-415, 29.9 x 18.6 x 8.3, slot bottoms from the top: L, N, +5 V, GND
wago_slot = 29.9 + 0.4;  wago_l = 18.6 + 0.4;  wago_wall = 2;
wago_z = [108.1, 75.8, 43.5, 11.2];
wago_x1 = sled_x[1] - 2;
// Zip-tie slots and wire notch
tie_z = [14, 141];
notch = [153, 166, 12];                // x0, x1, height
// 5 V supply SM-PLG06-05, 51 x 23.8, M3 screws 47 x 17.4 apart
sb = [51, 23.8];  sb_h = [47, 17.4];  sb_so = 6;
sb_c = [98 + sb[0] / 2, 12 + sb[1] / 2];
// ESP32
eb = [25, 48.5];  e_pcb = 1.6;  e_can = 3.2;  e_play = 0.25;
pad = 2.3;                             // rail height under the module
e_y = SY + pad + e_can;                // chip side of the board
e_c = [134.5, 45.5 + eb[1] / 2];
e_z0 = e_c[1] - eb[1] / 2;  e_z1 = e_c[1] + eb[1] / 2;
can_w = 15.72;  rail_w = 3.5;
hook = 0.8;  hook_up = 0.5;  arm_t = 1.2;  pocket = 2;

module post(x, z, r, h) translate([x, SY - 0.01, z]) rotate([-90, 0, 0]) cylinder(r = r, h = h + 0.01);
module insert(x, z, h, d, l) translate([x, SY + h - l - insert_relief, z]) rotate([-90, 0, 0]) cylinder(d = d, h = l + insert_relief + 1);
module ssr_at() for (x = ssr_x, s = [-1, 1]) translate([x + ssr[0] / 2, 0, ssr_z + ssr[1] / 2 + s * ssr_hole_dz / 2]) children();
module mos_at() for (x = mos_x, s = [-1, 1]) translate([x + mos[0] - mos_hole_in, 0, mos_z + mos[1] / 2 + s * mos_hole_dz / 2]) children();
module sb_at() for (sx = [-1, 1], sz = [-1, 1]) translate([sb_c[0] + sx * sb_h[0] / 2, 0, sb_c[1] + sz * sb_h[1] / 2]) children();
module tie_slots(x0, x1) for (z = tie_z, x = [x0 + 10 : 22 : x1 - 8], dx = [-3.5, 3.5])
    translate([x + dx, sled_y - 1, z]) cube([1.8, st + 2, 4.5]);

module sled_plate() difference() {
    translate([sled_x[0], sled_y, sled_z0]) cube([sled_x[1] - sled_x[0], st, sled_top - sled_z0]);
    for (x = posts) translate([x, sled_y - 1, post_z]) rotate([-90, 0, 0]) cylinder(d = m3_clear, h = st + 2);
}
module corner_relief() for (c = cb) if (c[1] < OH / 2) translate([c[0], sled_y - 1, c[1]]) rotate([-90, 0, 0]) hull() {
    cylinder(r = 5, h = st + 12);
    translate([c[0] < OW / 2 ? -5 : 5, 5, 0]) cylinder(r = 0.5, h = st + 12);
}
module wago_column() let(z0 = min(wago_z) - wago_wall, z1 = max(wago_z) + wago_slot + wago_wall)
    translate([wago_x1 - wago_l - 2, SY - 0.01, 0]) difference() {
        translate([0, 0, z0]) cube([wago_l + 2, 5, z1 - z0]);
        for (z = wago_z) translate([-0.01, -0.01, z]) cube([wago_l + 0.01, 5.1, wago_slot]);
        translate([wago_l - 8, -0.01, z0 - 0.01]) cube([4, 5.1, z1 - z0 + 0.02]);
    }

// Snap clip at a board end: arm outside the end face, catch over the pin side of the board
module clip(x0, x1, zface, dir) let(yb = SY - pocket, yc = e_y + e_pcb + e_play + hook_up, ytop = yc + 0.2 + hook + 0.4)
    translate([0, 0, zface]) mirror([0, 0, dir > 0 ? 0 : 1]) {
        translate([x0, yb, 0]) cube([x1 - x0, ytop - yb, arm_t]);
        multmatrix([[0, 0, 1, x0], [1, 0, 0, 0], [0, 1, 0, 0]]) linear_extrude(x1 - x0)
            polygon([[yc, 0.01], [yc, -hook], [yc + 0.2, -hook], [yc + 0.2 + hook, 0.01]]);
    }
module clip_pocket(x0, x1, zface, dir) translate([x0 - 1, SY - pocket, dir > 0 ? zface - 0.01 : zface - arm_t - 1]) cube([x1 - x0 + 2, pocket + 0.01, arm_t + 1]);
module clips() {
    for (s = [-1, 1]) clip(e_c[0] + s * 6.4 - (s > 0 ? 0 : 3), e_c[0] + s * 6.4 + (s > 0 ? 3 : 0), e_z1 + e_play, 1);
    clip(e_c[0] - 5, e_c[0] + 5, e_z0 - e_play, -1);
}
module clip_pockets() {
    for (s = [-1, 1]) clip_pocket(e_c[0] + s * 6.4 - (s > 0 ? 0 : 3), e_c[0] + s * 6.4 + (s > 0 ? 3 : 0), e_z1 + e_play, 1);
    clip_pocket(e_c[0] - 5, e_c[0] + 5, e_z0 - e_play, -1);
}

module sled() {
    difference() {
        union() {
            sled_plate();
            ssr_at() post(0, 0, 5, ssr_so);
            mos_at() post(0, 0, 3, mos_so);
            for (x = mos_x) translate([x + 2, SY - 0.01, mos_z + 2]) cube([6, mos_so + 0.01, mos[1] - 4]);   // rest under the terminals
            wago_column();
            sb_at() post(0, 0, 3.5, sb_so);
            // ESP32: rails under the module edges, pad under the USB-C connector, side walls
            for (s = [-1, 1]) translate([e_c[0] + s * (can_w / 2 - rail_w / 2) - rail_w / 2, SY - 0.01, e_z0 + 3]) cube([rail_w, pad + 0.01, 18]);
            translate([e_c[0] - 4, SY - 0.01, e_z1 - 7]) cube([8, pad + 0.01, 6.5]);
            for (s = [-1, 1]) translate([e_c[0] + s * (eb[0] / 2 + e_play) + (s > 0 ? 0 : -2), SY - 0.01, e_z0 + 4]) cube([2, e_y + 1 - SY, eb[1] - 8]);
        }
        ssr_at() insert(0, 0, ssr_so, m4_d, m4_l);
        mos_at() insert(0, 0, mos_so, m2_d, m2_l);
        sb_at() insert(0, 0, sb_so, m3_d, m3_l);
        tie_slots(sled_x[0], sled_x[0] + 96);
        tie_slots(sled_x[0] + 98, notch[0] - 8);
        for (z = wago_z) translate([wago_x1 - 10, sled_y - 1, z + 1]) cube([4, st + 2, wago_slot - 2]);
        translate([notch[0], sled_y - 1, sled_z0 - 1]) cube([notch[1] - notch[0], st + 2, notch[2] + 1]);
        translate([e_c[0] - 6.5, SY - 1, e_z1 + e_play]) cube([13, 1.01, sled_top - e_z1]);   // room for the USB-C plug
        clip_pockets();
        corner_relief();
    }
    clips();
}
if (sled == "print") translate([0, 0, -sled_y]) rotate([90, 0, 0]) sled();   // flat face on the bed
if (sled == "fitted") sled();
