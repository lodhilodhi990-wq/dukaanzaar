package pk.dukaanzaar.pos.ui;

import android.content.res.Configuration;
import android.view.Gravity;
import android.view.View;
import android.widget.LinearLayout;

/**
 * Responsive Viewport Helper for Android Portrait, 3-Pane Landscape & Tablet (sw600dp).
 */
public final class ResponsiveLayoutHelper {

    public enum ScreenMode {
        PORTRAIT_PHONE,
        LANDSCAPE_THREE_PANE,
        TABLET_THREE_PANE
    }

    private ResponsiveLayoutHelper() {}

    public static ScreenMode detectScreenMode(Configuration cfg) {
        if (cfg == null) return ScreenMode.PORTRAIT_PHONE;
        boolean isTablet = cfg.smallestScreenWidthDp >= 600;
        boolean isLand = cfg.orientation == Configuration.ORIENTATION_LANDSCAPE || cfg.screenWidthDp >= 720;
        if (isTablet && isLand) return ScreenMode.TABLET_THREE_PANE;
        if (isLand || cfg.screenWidthDp >= 680) return ScreenMode.LANDSCAPE_THREE_PANE;
        return ScreenMode.PORTRAIT_PHONE;
    }

    public static boolean isMultiPane(Configuration cfg) {
        return detectScreenMode(cfg) != ScreenMode.PORTRAIT_PHONE;
    }

    /**
     * Arranges Left (Categories/Modules 22%), Center (Workspace 46%), Right (Cart/Checkout 32%) side-by-side.
     */
    public static LinearLayout buildThreePaneContainer(LinearLayout root, View leftPane, View centerPane, View rightPane, int gapPx) {
        root.setOrientation(LinearLayout.HORIZONTAL);
        root.setGravity(Gravity.TOP);

        LinearLayout.LayoutParams lpLeft = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 0.22f);
        lpLeft.setMargins(0, 0, gapPx, 0);
        root.addView(leftPane, lpLeft);

        LinearLayout.LayoutParams lpCenter = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 0.46f);
        lpCenter.setMargins(0, 0, gapPx, 0);
        root.addView(centerPane, lpCenter);

        LinearLayout.LayoutParams lpRight = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 0.32f);
        root.addView(rightPane, lpRight);
        return root;
    }
}
