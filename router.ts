import "@fontsource/unbounded/latin-900.css";
import "@fontsource/unbounded/cyrillic-900.css";
import "@fontsource/oswald/latin-700.css";
import "@fontsource/oswald/cyrillic-700.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/cyrillic-600.css";
import "./theme.css";
if (/^\/(admin\/draw|draw(\/results)?)\/?$/.test(location.pathname)) {
  void import("./draw");
} else {
  void import("./main");
}
