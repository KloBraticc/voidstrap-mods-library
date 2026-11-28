import type { Register } from "voidstrap";

export const register: Register = (on) => {
  on("session.start", ($, e, next) => {
    $.modpages.add({
      id: "bad-apple",
      title: "Bad Apple!!",
      icon: "icon.ico",
      action: true,
    });
    return next(e);
  });

  on(
    "ui.event",
    { id: "bad-apple", plugin: "bad-apple", event: "menu" },
    ($) => {
      const result = $.web.open({
        url: "https://www.youtube.com/embed/FtutLA63Cp8?autoplay=1",
        title: "Bad Apple!!",
      });
      if (!result.ok) $.ui.toast("Bad Apple!!", result.reason);
    },
  );
};
