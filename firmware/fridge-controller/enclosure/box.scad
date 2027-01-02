// Power box of the fridge controller: shell and front panel. OpenSCAD 2021.01 or later, lengths in mm.
//
// The front panel carries every connector and, on its tray, the sled (sled.scad). Panel and sled
// form a drawer that slides out of the open-front shell fully wired. Seen from the front, left to
// right: FRIDGE, HEATER, FUSE, 120 VAC IN, PROBE.
// Outer size 198 W x 197 H x 61.6 D, for a 203 x 203 x 70 recess.
//
// Coordinates: X = width (left seen from the front = 0), Y = depth (panel face = 0), Z = height.
// M3 heat-set inserts: hole 4.0, length 5, with 2.5 relief below the insert.
use <BarlowCondensed-Bold.ttf>

part = "panel";   // shell | panel | lettering (each in print orientation) | none

t = 2.6;            // shell walls
pt = 3;             // panel thickness
st = 3;             // sled plate thickness
fit = 0.3;
engrave = 0.6;      // depth of the lettering inlay
$fn = 48;

OW = 198;  OH = 197;  // outer width, height
sled_y = 12;          // sled front face; the gap in front of it takes wires
shell_in_back = 59;   // inner face of the shell back wall
OD = shell_in_back + t;

insert_relief = 2.5;
m3_d = 4.0;  m3_l = 5;  m3_clear = 3.4;  m3_csk = 6.6;

// Connectors, measured on the parts used
band_z = 176;                                    // center height of the connector row
iec_cut = [26.54, 19.29];  iec_screw_dx = 40;    // IEC C14 inlet with screw flange
fuse_hole = 12.4;                                // 5 x 20 mm panel fuse holder
rec_hole = [22.2, 22.3];                         // snap-in NEMA 5-15 socket
gx12_hole = 13.4;                                // GX12 4-pin socket for the probes
rec_x = [30, 74];  fuse_x = 102;  iec_x = 138;  gx12_x = 178;

font = "Barlow Condensed:style=Bold";
label_size = 5;  label_z = 155;

// Sled position
tray_t = 3;
floor_z = t + fit;
sled_z0 = floor_z + tray_t;
SY = sled_y + st;                                // sled component face
post_z = 150;
posts = [28.7, 76.9, 110, 186];                  // hold-down screws, M3
cb = [[t + 4.5, t + 4.5], [OW - t - 4.5, t + 4.5], [t + 4.5, OH - t - 4.5], [OW - t - 4.5, OH - t - 4.5]];  // panel screws, M3 countersunk

module rrect(w, h, r) translate([r, r]) offset(r) square([w - 2 * r, h - 2 * r]);
module yext(y0, y1) translate([0, y1, 0]) rotate([90, 0, 0]) linear_extrude(y1 - y0) children();

module shell() difference() {
    union() {
        difference() {
            yext(pt, OD) rrect(OW, OH, 4);
            yext(pt - 1, shell_in_back) translate([t, t]) square([OW - 2 * t, OH - 2 * t]);
        }
        // corner bosses for the panel screws, with 45° gussets so the shell prints without support
        for (c = cb) translate([c[0], pt, c[1]]) rotate([-90, 0, 0]) hull() {
            cylinder(r = 4.5, h = 8.5);
            translate([c[0] < OW / 2 ? -4.5 : 4.5, c[1] < OH / 2 ? 4.5 : -4.5, 0]) cylinder(r = 0.5, h = 8.5 + 12);
        }
    }
    for (c = cb) translate([c[0], pt - 1, c[1]]) rotate([-90, 0, 0]) cylinder(d = m3_d, h = 1 + m3_l + insert_relief);
    // vents in the top wall
    for (i = [0 : 5]) translate([OW / 2 - 70 + i * 28, 22, OH - t - 1]) hull() for (dy = [0, 26]) translate([0, dy, 0]) cylinder(d = 3, h = t + 2, $fn = 16);
}

module flabel(txt) text(txt, size = label_size, font = font, halign = "center", valign = "center");
module panel_labels() {
    translate([rec_x[0], label_z]) flabel("FRIDGE");
    translate([rec_x[1], label_z]) flabel("HEATER");
    translate([fuse_x, label_z]) flabel("FUSE");
    translate([iec_x, label_z]) flabel("120 VAC IN");
    translate([gx12_x, label_z]) flabel("PROBE");
}
module on_face(y0, h) translate([0, y0 + h, 0]) rotate([90, 0, 0]) linear_extrude(h) children();

module panel() difference() {
    union() {
        yext(0, pt) rrect(OW, OH, 4);
        // inlet flange screws, M3 inserts
        for (s = [-1, 1]) translate([iec_x + s * iec_screw_dx / 2, pt - 0.01, band_z]) rotate([-90, 0, 0]) cylinder(r = 4, h = m3_l + insert_relief + 1);
        // tray, notched around the shell corner bosses
        difference() {
            translate([t + fit, pt - 0.01, floor_z]) cube([OW - 2 * t - 2 * fit, shell_in_back - 1 - pt, tray_t]);
            for (c = cb) if (c[1] < OH / 2) let(s = c[0] < OW / 2 ? -1 : 1, e = c[0] - s * 5.3)
                translate([0, 0, -1]) linear_extrude(30) polygon([[e, -1], [e, 24], [e + s * 16, 40], [e + s * 16, -1]]);
        }
        // sled channel, undersides at 45° for printing face down
        translate([t + 12, 0, 0]) rotate([90, 0, 90]) linear_extrude(OW - 2 * t - 24) {
            let(y0 = sled_y - 2, z0 = sled_z0 - 0.01) polygon([[y0 - 3, z0], [y0 + 2, z0], [y0 + 2, z0 + 3], [y0, z0 + 3]]);
            let(y0 = SY + fit, z0 = sled_z0 - 0.01) polygon([[y0, z0], [y0 + 3.7, z0], [y0 + 3.7, z0 + 3], [y0 + 1.5, z0 + 3], [y0, z0 + 1.5]]);
        }
        for (x = posts) translate([x, pt - 0.01, post_z]) rotate([-90, 0, 0]) cylinder(r = 4, h = sled_y - pt + 0.01);
    }
    for (x = rec_x) translate([x, -1, band_z]) rotate([-90, 0, 0]) linear_extrude(pt + 2) square(rec_hole, center = true);
    translate([iec_x, -1, band_z]) rotate([-90, 0, 0]) linear_extrude(pt + 2) square([iec_cut[0] + 2 * fit, iec_cut[1] + 2 * fit], center = true);
    for (s = [-1, 1]) translate([iec_x + s * iec_screw_dx / 2, -1, band_z]) rotate([-90, 0, 0]) cylinder(d = m3_d, h = 1 + pt + m3_l);
    translate([fuse_x, -1, band_z]) rotate([-90, 0, 0]) cylinder(d = fuse_hole, h = pt + 2);
    translate([gx12_x, -1, band_z]) rotate([-90, 0, 0]) cylinder(d = gx12_hole, h = pt + 2);
    for (c = cb) translate([c[0], -1, c[1]]) rotate([-90, 0, 0]) {
        cylinder(d = m3_clear, h = pt + 2);
        translate([0, 0, 1]) cylinder(d1 = m3_csk, d2 = m3_clear, h = (m3_csk - m3_clear) / 2);
    }
    for (x = posts) translate([x, sled_y - m3_l - insert_relief, post_z]) rotate([-90, 0, 0]) cylinder(d = m3_d, h = m3_l + insert_relief + 1);
    on_face(-1, engrave + 1) panel_labels();      // recesses, filled by the lettering
}
module lettering() on_face(0, engrave) panel_labels();

if (part == "shell") translate([0, 0, OD]) rotate([-90, 0, 0]) shell();              // back wall on the bed
if (part == "panel") translate([0, OH, 0]) rotate([90, 0, 0]) panel();               // face on the bed
if (part == "lettering") translate([0, OH, 0]) rotate([90, 0, 0]) lettering();       // same origin as the panel
