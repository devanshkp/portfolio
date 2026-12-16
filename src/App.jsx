import { createElement, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  AnimatePresence,
  animate,
  motion,
  useReducedMotion,
} from "framer-motion";
import { ArrowUpRight, Github, Linkedin, Mail, Moon, Sun } from "lucide-react";
import HeroScene from "./HeroScene.jsx";

const Motion = motion;

const resumeUrl =
  "https://drive.google.com/file/d/1EV7j6v1AqeVic54YIpfWG94guPpH6B84/view?usp=sharing";
const transcriptUrl =
  "https://drive.google.com/file/d/1uSwKV8XJ4xjsUTqb2Gu5kiAunX_YQH0U/view?usp=sharing";

const projects = [
  {
    title: "Resumatica",
    description:
      "AI-powered resume builder for tailored applications, ATS checks, keyword optimization, and clean PDF exports.",
    year: "2026",
    type: "Web",
    link: "https://resumatica.com",
    repo: null,
    image: "/images/resumatica.jpeg",
  },
  {
    title: "AI Mushroom Classifier",
    description:
      "Real-time species recognition app using a custom deep learning model and transfer learning.",
    year: "2025",
    type: "ML",
    link: "https://ai-mushroom-classifier-r2ed.vercel.app/",
    repo: "https://github.com/devanshkp/ai-mushroom-classifier",
    image: "/images/mushroom-classifier.png",
  },
  {
    title: "Synapse",
    description:
      "Mobile quiz app with secure auth, social features, contextual hints, and 4,000+ questions.",
    year: "2024",
    type: "Mobile",
    link: "https://github.com/devanshkp/synapse-quiz-app",
    repo: "https://github.com/devanshkp/synapse-quiz-app",
    image: "/images/synapse.png",
  },
  {
    title: "Forge",
    description:
      "Offline-first workout tracker with progress insights, routine planning, and local-first logging.",
    year: "2025",
    type: "WIP",
    link: "https://github.com/devanshkp/workout-tracker",
    repo: "https://github.com/devanshkp/workout-tracker",
    image: "/images/forge.png",
  },
];

const experience = [
  {
    company: "Westpac",
    role: "Software Engineer",
    period: "Nov 2025 - Current",
    description:
      "Leading AI initiatives and system architecture within the UNITE space.",
  },
  {
    company: "aka studio",
    role: "Software Engineer Intern",
    period: "Mar 2024 - Jun 2024",
    description:
      "Developed interactive UI components, product features, and core workflows.",
  },
];

const education = {
  institution: "Griffith University",
  degree: "Bachelor of Computer Science, Software Development major",
  period: "Mar 2022 - Jul 2025",
  gpa: "GPA: 6.54/7",
};

const socials = [
  {
    label: "GitHub",
    href: "https://github.com/devanshkp/",
    icon: Github,
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/devansh-kapoor/",
    icon: Linkedin,
  },
  {
    label: "Email",
    href: "mailto:devansh.kp@outlook.com",
    icon: Mail,
  },
];

const EASE = [0.22, 1, 0.36, 1];
const PILL_SPRING = { type: "spring", stiffness: 520, damping: 42, mass: 0.9 };

// Feeds the cursor position into CSS vars for the border-glow effect.
function trackPointer(event) {
  const target = event.currentTarget;
  const rect = target.getBoundingClientRect();
  target.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  target.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

function RevealName({ text }) {
  const prefersReduced = useReducedMotion();

  return (
    <h1 aria-label={text}>
      {text.split("").map((char, index) => (
        <Motion.span
          key={`${char}-${index}`}
          className="name-char"
          aria-hidden="true"
          initial={{
            opacity: 0,
            y: prefersReduced ? 0 : 10,
            filter: prefersReduced ? "blur(0px)" : "blur(8px)",
          }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{
            delay: 0.18 + index * 0.034,
            duration: 0.7,
            ease: EASE,
          }}
        >
          {char === " " ? "\u00a0" : char}
        </Motion.span>
      ))}
    </h1>
  );
}

function Section({ eyebrow, children, className = "", id }) {
  const prefersReduced = useReducedMotion();

  return (
    <Motion.section
      id={id}
      className={`section ${className}`}
      initial={{ opacity: 0, y: prefersReduced ? 0 : 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, ease: EASE }}
    >
      <div className="section-heading">
        <h2>{eyebrow}</h2>
        <Motion.span
          className="section-rule"
          aria-hidden="true"
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 1.2, delay: 0.25, ease: EASE }}
        />
      </div>
      {children}
    </Motion.section>
  );
}

const pad = (value) => String(value).padStart(2, "0");

const ENTER_FROM_BELOW = "inset(100% 0% 0% 0%)";
const ENTER_FROM_ABOVE = "inset(0% 0% 100% 0%)";
const FULL_CLIP = "inset(0% 0% 0% 0%)";
const HIDDEN_CLIP = "inset(0% 0% 100% 0%)";

function ProjectShowcase() {
  const prefersReduced = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [highlight, setHighlight] = useState(null);
  const mediaRefs = useRef([]);
  const shownRef = useRef(0);
  const layerRef = useRef(1);
  const intentRef = useRef(0);
  const activeProject = projects[activeIndex];

  useEffect(() => () => clearTimeout(intentRef.current), []);

  // Every screenshot is rendered exactly once and stacked. Switching lifts the
  // target to the top and wipes it in over whatever is currently visible, so
  // rapid hovering can never queue up duplicate copies of an image.
  useEffect(() => {
    const previous = shownRef.current;
    if (activeIndex === previous) return;
    shownRef.current = activeIndex;

    const el = mediaRefs.current[activeIndex];
    if (!el) return;
    layerRef.current += 1;
    el.style.zIndex = String(layerRef.current);

    // Once the new image fully covers the frame, hide the ones beneath it.
    const hideOthers = () => {
      if (shownRef.current !== activeIndex) return;
      mediaRefs.current.forEach((img, index) => {
        if (img && index !== activeIndex) img.style.clipPath = HIDDEN_CLIP;
      });
    };

    if (prefersReduced) {
      el.style.clipPath = FULL_CLIP;
      hideOthers();
      return;
    }
    const controls = animate(
      el,
      {
        clipPath: [
          activeIndex > previous ? ENTER_FROM_BELOW : ENTER_FROM_ABOVE,
          FULL_CLIP,
        ],
        scale: [1.05, 1],
      },
      { duration: 0.7, ease: EASE },
    );
    controls.then(hideOthers);
  }, [activeIndex, prefersReduced]);

  const activate = (index, immediate = false) => {
    setHighlight(index);
    clearTimeout(intentRef.current);
    // A short hover intent so sweeping the cursor across rows doesn't fire a
    // wipe for every row it passes over.
    if (immediate) setActiveIndex(index);
    else intentRef.current = setTimeout(() => setActiveIndex(index), 70);
  };

  return (
    <div className="project-showcase">
      <div className="featured-project glow" onPointerMove={trackPointer}>
        <div className="featured-media">
          <div className="featured-stack">
            {projects.map((project, index) => (
              <img
                key={project.title}
                ref={(el) => {
                  mediaRefs.current[index] = el;
                }}
                src={project.image}
                alt={index === activeIndex ? `${project.title} preview` : ""}
                aria-hidden={index === activeIndex ? undefined : "true"}
                style={index === 0 ? { zIndex: 1 } : undefined}
                decoding="async"
              />
            ))}
          </div>

          <div className="featured-meta">
            <span className="featured-count">
              {pad(activeIndex + 1)}
              <span aria-hidden="true"> / </span>
              {pad(projects.length)}
            </span>
            <span className="featured-title">
              <AnimatePresence mode="popLayout" initial={false}>
                <Motion.span
                  key={activeProject.title}
                  initial={{ y: "100%", opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: "-100%", opacity: 0 }}
                  transition={{ duration: 0.28, ease: EASE }}
                >
                  {activeProject.title.toLowerCase()}
                </Motion.span>
              </AnimatePresence>
            </span>
          </div>
        </div>
      </div>

      <div
        className="project-list glow"
        onPointerMove={trackPointer}
        onPointerLeave={(event) => {
          // A finger "leaves" the moment it lifts, which would clear the
          // highlight straight after a tap. On touch, keep it until another
          // row is tapped, like the other buttons' sticky :hover.
          if (event.pointerType === "mouse") setHighlight(null);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setHighlight(null);
        }}
      >
        {projects.map((project, index) => (
          <a
            href={project.link}
            target="_blank"
            rel="noopener noreferrer"
            key={project.title}
            className={`project-row${highlight === index ? " is-active" : ""}`}
            onPointerEnter={(event) =>
              activate(index, event.pointerType !== "mouse")
            }
            onFocus={() => activate(index, true)}
          >
            {highlight === index && (
              <Motion.span
                className="row-pill"
                layoutId="project-pill"
                transition={PILL_SPRING}
                aria-hidden="true"
              />
            )}
            <span className="project-year">{project.year}</span>
            <span className="project-copy">
              <strong>
                {project.title}
                <ArrowUpRight aria-hidden="true" />
              </strong>
              <span>{project.description}</span>
            </span>
            <span className="project-type">{project.type}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

const dockLinks = [
  { id: "top", label: "Profile" },
  { id: "work", label: "Projects" },
  // About and the contact links read as one closing chapter, so one tab
  // covers both: it lands on the personal note, with the links right after.
  { id: "about", label: "Connect" },
];

// Scroll to an in-page section without writing its #hash into the URL, so a
// refresh starts where the user actually is rather than jumping back to the
// last section they tapped. Honours scroll-behavior (and reduced motion).
function scrollToSection(event, id) {
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  target.scrollIntoView({ block: "start" });
}

function useActiveSection() {
  const [active, setActive] = useState("top");

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const doc = document.documentElement;
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 4) {
        setActive(dockLinks[dockLinks.length - 1].id);
        return;
      }
      // At the very top it's always the profile, however much of the next
      // section a tall screen already shows.
      if (window.scrollY < 8) {
        setActive("top");
        return;
      }
      // A section takes over once its top rises past the upper third of the
      // screen, so the profile holds until you've really scrolled into work.
      let current = "top";
      for (const { id } of dockLinks) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.33)
          current = id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return active;
}

// A small, quiet nod for those who know.
function StrawHat() {
  return (
    <svg
      className="straw-hat"
      viewBox="0 0 32 20"
      fill="none"
      aria-hidden="true"
    >
      <ellipse className="straw-hat-brim" cx="16" cy="13" rx="14.5" ry="4" />
      <path
        className="straw-hat-crown"
        d="M9.5 12.2C9.5 6.4 12.4 3 16 3s6.5 3.4 6.5 9.2c-4.3 1.2-8.7 1.2-13 0Z"
      />
      <path className="straw-hat-band" d="M9.6 10.6c4.2 1.3 8.6 1.3 12.8 0" />
    </svg>
  );
}

function DockNav({ isLight, onToggleTheme }) {
  const active = useActiveSection();
  const [hovered, setHovered] = useState(null);
  // The section a dock link was tapped for. The pill waits there while the
  // page scrolls to it, rather than tracking each section it passes on the way.
  const [pending, setPending] = useState(null);
  // Only ever point at a tab that exists, so a stale id (e.g. state kept
  // across a hot reload after the tabs change) can't leave the dock empty.
  const pillTarget =
    [hovered, pending, active].find((id) =>
      dockLinks.some((link) => link.id === id),
    ) ?? dockLinks[0].id;

  // The pill stays on the tapped section for the whole trip and after it, and
  // only hands back to scroll tracking once the user scrolls the page
  // themselves. Releasing on arrival would let the bottom-of-page rule steal
  // it (About lands at the very bottom, which reads as Contact).
  useEffect(() => {
    if (!pending) return undefined;
    const release = () => setPending(null);
    let settled = false;
    const settle = () => {
      settled = true;
    };
    let idle = setTimeout(settle, 250); // in case the page never moves
    const onScroll = () => {
      // Once the jump has come to rest, any further scroll is the user's.
      if (settled) {
        release();
        return;
      }
      clearTimeout(idle);
      idle = setTimeout(settle, 180);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(idle);
      window.removeEventListener("scroll", onScroll);
    };
  }, [pending]);

  return (
    <nav
      className="dock-nav glow"
      aria-label="Floating navigation"
      onPointerMove={trackPointer}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") setHovered(null);
      }}
    >
      {dockLinks.map(({ id, label }) => (
        <a
          key={id}
          href={`#${id}`}
          className={pillTarget === id ? "is-active" : undefined}
          aria-current={active === id ? "location" : undefined}
          // Only a mouse hovers. Touch taps go straight to `pending` on click.
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setHovered(id);
          }}
          // A tap can focus the link too; only keyboard focus should hold the
          // pill, or it would stay stuck here after the user scrolls away.
          onFocus={(event) => {
            if (event.currentTarget.matches(":focus-visible")) setHovered(id);
          }}
          // Pressing another link blurs this one before its click lands, so
          // only clear a hover this link itself holds. Clearing any hover
          // here dropped the pill back onto the current section for the
          // length of the press.
          onBlur={() =>
            setHovered((current) => (current === id ? null : current))
          }
          onClick={(event) => {
            scrollToSection(event, id);
            setHovered(null);
            setPending(id === active ? null : id);
          }}
        >
          {pillTarget === id && (
            <Motion.span
              className="dock-pill"
              layoutId="dock-pill"
              transition={PILL_SPRING}
              aria-hidden="true"
            />
          )}
          <span>{label}</span>
        </a>
      ))}
      <span className="dock-divider" aria-hidden="true" />
      <button
        type="button"
        className="theme-toggle"
        aria-label={isLight ? "Switch to dark theme" : "Switch to light theme"}
        onClick={onToggleTheme}
      >
        <AnimatePresence mode="wait" initial={false}>
          <Motion.span
            key={isLight ? "sun" : "moon"}
            className="theme-icon"
            initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE }}
          >
            {isLight ? <Sun /> : <Moon />}
          </Motion.span>
        </AnimatePresence>
      </button>
    </nav>
  );
}

function applyTheme(light) {
  const color = light ? "#f3f3f0" : "#0a0a0a";
  document.documentElement.classList.toggle("light-theme", light);
  document.documentElement.style.backgroundColor = color;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute("content", color);
  });
}

function App() {
  const [isLight, setIsLight] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    applyTheme(isLight);
  }, [isLight]);

  const toggleTheme = (event) => {
    const next = !isLight;
    const commit = () => {
      applyTheme(next);
      flushSync(() => setIsLight(next));
    };

    if (!document.startViewTransition || prefersReduced) {
      commit();
      return;
    }

    // Grow the new theme out of the toggle button as a circle.
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX || rect.left + rect.width / 2;
    const y = event.clientY || rect.top + rect.height / 2;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = document.startViewTransition(commit);
    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${radius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 700,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {});
  };

  const pageVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.08, delayChildren: 0.08 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: prefersReduced ? 0 : 18 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.65, ease: EASE },
    },
  };

  return (
    <div className="site-shell">
      <Motion.main
        id="top"
        className="page"
        variants={pageVariants}
        initial="hidden"
        animate="visible"
      >
        <Motion.section className="intro" variants={itemVariants}>
          <HeroScene
            theme={isLight ? "light" : "dark"}
            reducedMotion={prefersReduced}
          />

          <div className="profile-lockup">
            <RevealName text="Devansh Kapoor" />
            <p>Software Engineer @ Westpac</p>
          </div>

          <div className="intro-copy">
            <p>
              Building functional, scalable web experiences with a{" "}
              <em>designer's eye.</em>
            </p>
            <p>
              I focus on polished interfaces, thoughtful interactions, and
              reliable engineering across modern web, mobile, and AI products.
            </p>
            <p>
              Previously, I have crafted product interfaces, machine learning
              tools, and mobile experiences. View my{" "}
              <a href={resumeUrl} target="_blank" rel="noopener noreferrer">
                <span>resume</span>
                <ArrowUpRight aria-hidden="true" />
              </a>{" "}
              to learn more about my experience, or jump to my{" "}
              <a
                href="#work"
                onClick={(event) => scrollToSection(event, "work")}
              >
                <span>selected work</span>
              </a>
              .
            </p>
          </div>
        </Motion.section>

        <Section eyebrow="projects" className="wide" id="work">
          <ProjectShowcase />
        </Section>

        <Section eyebrow="work">
          <div className="timeline">
            {experience.map((job) => {
              const isCurrent = job.period.includes("Current");
              return (
                <article key={job.company} className="timeline-item">
                  <div>
                    <h3>{job.company}</h3>
                    <p>{job.role}</p>
                  </div>
                  <span className={isCurrent ? "is-current" : undefined}>
                    {job.period}
                  </span>
                  <p>{job.description}</p>
                </article>
              );
            })}
          </div>
        </Section>

        <Section eyebrow="education">
          <article className="education-card">
            <div>
              <h3>{education.institution}</h3>
              <p>{education.degree}</p>
              <span>{education.gpa}</span>
            </div>
            <span>{education.period}</span>
            <a
              href={transcriptUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glow"
              onPointerMove={trackPointer}
            >
              <span>Academic transcript</span>
              <ArrowUpRight aria-hidden="true" />
            </a>
          </article>
        </Section>

        <Section eyebrow="me" id="about">
          <div className="about-copy">
            <p>
              I’m based on the Gold Coast and like building things that are
              useful, polished, and well put together. Lately I’ve been working
              across full-stack tools, mobile apps, machine learning
              experiments, and automation.
            </p>
            <p>
              Outside of coding, I’m usually at the gym or winding down with
              games and shows, One Piece especially (keep an eye out for a
              straw hat in the waves up top). Always happy to chat about
              product ideas, collaboration, or a good technical rabbit hole.
            </p>
          </div>
        </Section>

        <Section eyebrow="connect" className="contact-section" id="contact">
          <div className="social-grid">
            {socials.map(({ label, href, icon }) => (
              <a
                href={href}
                target={href.startsWith("mailto:") ? undefined : "_blank"}
                rel={
                  href.startsWith("mailto:") ? undefined : "noopener noreferrer"
                }
                key={label}
                className="glow"
                onPointerMove={trackPointer}
              >
                <span>{label}</span>
                <span className="social-icon" aria-hidden="true">
                  {createElement(icon)}
                  <ArrowUpRight className="social-arrow" />
                </span>
              </a>
            ))}
          </div>
        </Section>
      </Motion.main>

      <footer className="footer">
        <span className="footer-sign">
          <StrawHat />
          2026 / Devansh Kapoor
        </span>
        <a href="mailto:devansh.kp@outlook.com">devansh.kp@outlook.com</a>
      </footer>

      <DockNav isLight={isLight} onToggleTheme={toggleTheme} />
    </div>
  );
}

export default App;
