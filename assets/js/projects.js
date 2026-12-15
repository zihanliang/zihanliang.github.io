// Projects page: cards below the first screen rise in once as they enter it.
// Cards already on screen at load are shown at once, and the page is complete
// without this script; it only adds the entrances.
(function () {
  const page = document.querySelector(".projects-page");
  if (!page || !("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const below = Array.from(page.querySelectorAll("[data-reveal]")).filter(
    (item) => item.getBoundingClientRect().top > window.innerHeight * 0.9
  );
  if (below.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -6% 0px", threshold: 0 }
  );

  below.forEach((item) => item.classList.add("will-reveal"));
  page.classList.add("can-reveal");
  below.forEach((item) => observer.observe(item));
})();
