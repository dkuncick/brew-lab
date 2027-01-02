// Drilling jig for the USB-C panel extension in the side wall of the shell (box.scad).
// Hooks over the back and top faces of the printed shell, on the PROBE side. Pilot hole 3.3 mm and
// four marks on the 21.5 mm circle. Hole center: 19.6 mm from the back face, 49 mm below the top face.
include <box.scad>
part = "none";
jig_part = "print";        // print | fitted
hole_y = 42;  hole_z = 148;  usb_hole = 21.5;
jt = 4;                  // plate thickness = drill guide length
lip = 3;  lip_in = 10;   // lips over the back and top faces
py0 = hole_y - 18;  pz0 = hole_z - 18;
module jig() difference() {
    union() {
        translate([OW, py0, pz0]) cube([jt, OD + lip - py0, OH + lip - pz0]);            // plate on the side wall
        translate([OW - lip_in, OD, pz0]) cube([lip_in + jt, lip, OH + lip - pz0]);       // back lip
        translate([OW - lip_in, py0, OH]) cube([lip_in + jt, OD + lip - py0, lip]);       // top lip
    }
    translate([OW - 1, hole_y, hole_z]) rotate([0, 90, 0]) cylinder(d = 3.3, h = jt + 2, $fn = 24);   // pilot drill guide
    for (a = [0 : 90 : 270]) translate([OW - 1, hole_y + usb_hole / 2 * cos(a), hole_z + usb_hole / 2 * sin(a)])
        rotate([0, 90, 0]) cylinder(d = 1.6, h = jt + 2, $fn = 12);                       // marker dots on the 21.5 circle
    // outside face labels (engraved)
    translate([OW + jt - 0.6, OD - 4.5, (pz0 + OH) / 2 - 6]) rotate([90, -90, 90]) linear_extrude(1) text("BACK", size = 4.5, font = font, halign = "center", valign = "center");
    translate([OW + jt - 0.6, hole_y, OH - 6]) rotate([90, 0, 90]) linear_extrude(1) text("TOP", size = 4.5, font = font, halign = "center", valign = "center");
}
if (jig_part == "print") translate([0, 0, OW + jt]) rotate([0, 90, 0]) jig();   // outside face on the bed
if (jig_part == "fitted") jig();
