package org.aclrehab.mock;

import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;

final class LegIllustration {
    private static final int INK = Color.rgb(20, 22, 58);
    private static final int PURPLE = Color.rgb(75, 59, 255);
    private static final int LEG = Color.rgb(230, 218, 215);
    private static final int CONTOUR = Color.rgb(128, 105, 116);
    private static final int KNEECAP = Color.rgb(211, 192, 193);

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

    void drawFitting(Canvas canvas) {
        Path leg = new Path();
        leg.moveTo(138, 227);
        leg.cubicTo(134, 257, 144, 283, 151, 314);
        leg.cubicTo(155, 329, 160, 336, 156, 350);
        leg.cubicTo(153, 370, 157, 385, 161, 409);
        leg.cubicTo(165, 428, 166, 441, 162, 450);
        leg.cubicTo(158, 460, 170, 463, 187, 461);
        leg.cubicTo(203, 460, 201, 452, 193, 445);
        leg.cubicTo(188, 435, 193, 421, 197, 403);
        leg.cubicTo(206, 376, 207, 362, 202, 348);
        leg.cubicTo(198, 336, 205, 327, 211, 308);
        leg.cubicTo(222, 279, 225, 247, 222, 227);
        leg.close();
        silhouette(canvas, leg);
        fill(KNEECAP);
        canvas.drawOval(164, 322, 194, 350, paint);

        Path shinCable = new Path();
        shinCable.moveTo(200, 268);
        shinCable.cubicTo(232, 279, 224, 319, 213, 344);
        shinCable.cubicTo(205, 363, 214, 371, 194, 385);
        stroke(INK, 2);
        canvas.drawPath(shinCable, paint);

        Path clipCable = new Path();
        clipCable.moveTo(196, 270);
        clipCable.cubicTo(263, 258, 268, 336, 293, 383);
        canvas.drawPath(clipCable, paint);

        fill(PURPLE);
        canvas.drawRoundRect(141, 256, 220, 279, 7, 7, paint);
        fill(INK);
        canvas.drawRoundRect(158, 251, 202, 284, 7, 7, paint);
        fill(Color.rgb(217, 45, 58));
        canvas.drawCircle(193, 266, 3.4f, paint);

        fill(PURPLE);
        canvas.drawRoundRect(157, 377, 204, 395, 6, 6, paint);
        fill(INK);
        canvas.drawRoundRect(167, 372, 194, 400, 6, 6, paint);

        Path hand = new Path();
        hand.moveTo(302, 434);
        hand.cubicTo(292, 426, 289, 416, 284, 409);
        hand.cubicTo(279, 403, 286, 400, 290, 404);
        hand.lineTo(295, 409);
        hand.lineTo(294, 385);
        hand.cubicTo(294, 378, 303, 378, 304, 385);
        hand.lineTo(306, 404);
        hand.cubicTo(307, 398, 314, 397, 317, 403);
        hand.cubicTo(320, 400, 326, 403, 327, 408);
        hand.cubicTo(336, 405, 338, 419, 329, 435);
        hand.close();
        silhouette(canvas, hand);
        fill(PURPLE);
        canvas.drawRoundRect(289, 379, 308, 390, 4, 4, paint);

        leader(canvas, 121, 267, 154, 267);
        label(canvas, "Thigh unit", 45, 263);
        leader(canvas, 120, 311, 153, 311);
        label(canvas, "Pad sites", 45, 299);
        label(canvas, "Follow your", 45, 318);
        label(canvas, "physio", 45, 335);
        leader(canvas, 129, 385, 163, 385);
        label(canvas, "Shin sensor", 45, 381);
        label(canvas, "Finger clip", 268, 454);
    }

    void drawSeatedKnee(Canvas canvas) {
        fill(Color.rgb(218, 220, 234));
        canvas.drawRoundRect(48, 404, 141, 416, 6, 6, paint);
        canvas.drawRoundRect(61, 411, 71, 504, 4, 4, paint);
        Path leg = new Path();
        leg.moveTo(72, 315);
        leg.cubicTo(97, 326, 104, 338, 126, 346);
        leg.cubicTo(154, 353, 183, 350, 211, 352);
        leg.cubicTo(232, 352, 242, 362, 249, 379);
        leg.cubicTo(254, 397, 266, 423, 282, 453);
        leg.cubicTo(291, 473, 299, 482, 309, 487);
        leg.cubicTo(322, 492, 341, 496, 344, 507);
        leg.cubicTo(346, 519, 309, 520, 285, 513);
        leg.cubicTo(274, 509, 271, 496, 266, 483);
        leg.cubicTo(252, 455, 231, 431, 224, 411);
        leg.cubicTo(220, 402, 213, 398, 203, 398);
        leg.cubicTo(174, 397, 146, 407, 114, 407);
        leg.cubicTo(85, 407, 73, 394, 68, 374);
        leg.cubicTo(63, 356, 61, 333, 72, 315);
        leg.close();
        silhouette(canvas, leg);

        fill(KNEECAP);
        canvas.drawOval(217, 360, 239, 382, paint);
        leader(canvas, 224, 334, 226, 358);
        label(canvas, "Knee", 208, 325);
        stroke(PURPLE, 1.5f);
        paint.setPathEffect(new DashPathEffect(new float[]{4, 4}, 0));
        canvas.drawLine(237, 375, 341, 375, paint);
        paint.setPathEffect(null);
        canvas.drawArc(177, 315, 297, 435, 0, 60, false, paint);
        label(canvas, "60° example", 277, 428);
    }

    void drawStraightLegRaise(Canvas canvas, float lift) {
        fill(Color.rgb(218, 220, 234));
        canvas.drawRoundRect(43, 461, 347, 471, 5, 5, paint);
        canvas.drawRoundRect(43, 418, 105, 442, 10, 10, paint);

        Path support = new Path();
        support.moveTo(120, 430);
        support.cubicTo(133, 413, 158, 388, 181, 371);
        support.cubicTo(194, 361, 206, 363, 213, 375);
        support.cubicTo(222, 394, 228, 414, 239, 439);
        support.cubicTo(245, 445, 262, 447, 263, 455);
        support.cubicTo(262, 462, 237, 462, 226, 458);
        support.cubicTo(216, 448, 207, 423, 198, 400);
        support.cubicTo(180, 422, 159, 446, 143, 453);
        support.close();
        fill(Color.rgb(209, 193, 204));
        canvas.drawPath(support, paint);
        stroke(CONTOUR, 1.2f);
        canvas.drawPath(support, paint);

        canvas.save();
        canvas.rotate(-30 * lift, 134, 437);
        Path straightLeg = new Path();
        straightLeg.moveTo(118, 421);
        straightLeg.cubicTo(137, 414, 172, 420, 205, 425);
        straightLeg.cubicTo(237, 421, 267, 433, 297, 435);
        straightLeg.cubicTo(305, 433, 305, 419, 306, 411);
        straightLeg.cubicTo(307, 400, 320, 402, 320, 412);
        straightLeg.cubicTo(320, 424, 315, 438, 317, 449);
        straightLeg.cubicTo(318, 458, 308, 460, 297, 457);
        straightLeg.cubicTo(261, 456, 233, 453, 207, 454);
        straightLeg.cubicTo(173, 455, 136, 467, 119, 453);
        straightLeg.close();
        silhouette(canvas, straightLeg);
        fill(KNEECAP);
        canvas.drawOval(199, 426, 220, 437, paint);
        canvas.restore();

        Path shirt = new Path();
        shirt.moveTo(78, 423);
        shirt.cubicTo(88, 411, 110, 416, 122, 422);
        shirt.lineTo(136, 431);
        shirt.lineTo(132, 458);
        shirt.cubicTo(112, 463, 88, 456, 77, 449);
        shirt.close();
        fill(PURPLE);
        canvas.drawPath(shirt, paint);
        fill(LEG);
        canvas.drawOval(52, 404, 83, 431, paint);
        stroke(CONTOUR, 1.2f);
        canvas.drawOval(52, 404, 83, 431, paint);
    }

    private void silhouette(Canvas canvas, Path shape) {
        fill(LEG);
        canvas.drawPath(shape, paint);
        stroke(CONTOUR, 1.3f);
        canvas.drawPath(shape, paint);
    }

    private void leader(Canvas canvas, float x, float y, float endX, float endY) {
        stroke(INK, 1);
        canvas.drawLine(x, y, endX, endY, paint);
    }

    private void label(Canvas canvas, String text, float x, float y) {
        fill(INK);
        paint.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        paint.setTextSize(14);
        canvas.drawText(text, x, y, paint);
    }

    private void fill(int color) {
        paint.setColor(color);
        paint.setStyle(Paint.Style.FILL);
    }

    private void stroke(int color, float width) {
        paint.setColor(color);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(width);
    }
}
