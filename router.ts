if (/^\/(admin\/)?draw\/?$/.test(location.pathname)) {
  void import("./draw");
} else {
  void import("./main");
}
