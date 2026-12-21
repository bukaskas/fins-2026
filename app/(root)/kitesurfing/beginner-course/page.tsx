import { buildMetadata } from "@/lib/metadata";

export const metadata = buildMetadata({
  title: "Beginner Kitesurfing Course",
  description:
    "Start kitesurfing from scratch at Fins — a beginner course on safe, flat water.",
  image: "/images/hero_images/kitesurfing_desktop2.webp",
  path: "/kitesurfing/beginner-course",
});

import beginnerPhoto from "@/public/images/webphotos_fins/webphoto_29.webp";
import {
  CourseAside,
  CourseFlow,
  CourseHero,
  CourseIntro,
  CourseLayout,
  FlowLink,
  InfoCard,
} from "@/components/kitesurfing/CourseDetail";

import {
  BEGINNER_HOURS,
  GROUP_SIZE_LABEL,
  KITE_COURSES,
  beginnerSessionLength,
  formatCourseEGP,
} from "@/lib/kitesurfing-courses";

const course = KITE_COURSES.beginner;

/* The course hours split evenly across the three sessions, by format. */
const sessionLength = `${beginnerSessionLength("private")} private · ${beginnerSessionLength("group")} group`;

function BeginnerCoursePage() {
  return (
    <main className="bg-neu-base min-h-screen font-[family-name:var(--font-raleway)] text-neu-fg">
      <CourseHero
        title={course.name}
        course="beginner"
        bookLabel="Book beginner course"
        description="A structured first step into kitesurfing with focused coaching, safety-first progression, and enough water time to start riding."
        image={beginnerPhoto}
        imageAlt="Beginner kitesurfing lesson at Fins"
      />

      <CourseLayout
        aside={
          <CourseAside
            title="Course details"
            rows={[
              {
                label: "Private duration",
                value: `${BEGINNER_HOURS.private} hours`,
              },
              {
                label: "Group duration",
                value: `${BEGINNER_HOURS.group} hours`,
              },
              { label: "Course length", value: course.length },
              {
                label: "Private price",
                value: formatCourseEGP(course.privatePriceCents),
              },
              {
                label: "Group price",
                value: `${formatCourseEGP(course.groupPriceCents)} per person`,
              },
              { label: "Group size", value: GROUP_SIZE_LABEL },
            ]}
            note="The exact pace depends on wind conditions and student progress. The goal is not to rush through the hours, but to build the right habits and confidence step by step."
            course="beginner"
            bookLabel="Book beginner course"
          />
        }
      >
        <CourseIntro
          title="Build the skills to get your first rides."
          description="The beginner course is aimed at helping students experience their first water starts. It is the best option for anyone who wants to get the feeling of getting on the board and starting their first rides with the support of an instructor."
        />

        <CourseFlow
          title="How the course flows"
          stepLabel="Session"
          note={`Three sessions over ${course.length}, all of them in the water. The wind sets the exact schedule.`}
          inWater
          before={{
            title: "Before you start",
            description:
              "Meet your instructor, get fitted for a wetsuit, harness and impact vest, and check the day's wind.",
          }}
          steps={[
            {
              title: "Kite control",
              duration: sessionLength,
              description:
                "Start with safety, equipment handling, and controlled kite flying until you can steer the kite with confidence.",
            },
            {
              title: "Body dragging",
              duration: sessionLength,
              description:
                "Use the kite's power to drag yourself, relaunch the kite, and recover your board.",
            },
            {
              title: "Water start",
              duration: sessionLength,
              description:
                "Put the board on your feet and get up for your first rides with direct instructor feedback.",
            },
          ]}
          after={{
            title: "After the course",
            description: (
              <>
                You can water start and ride short distances. Next: Take an{" "}
                <FlowLink href="/kitesurfing/refresher-course">
                  extra session
                </FlowLink>{" "}
                to learn control riding, then rent gear or come back with your
                own on a{" "}
                <FlowLink href="/kitesurfing#member">kiter day pass</FlowLink>.
              </>
            ),
          }}
        />

        <InfoCard
          title="Who this course is for"
          items={[
            "First-time students with no previous experience",
            "Guests who want a structured multi-session program",
            "Riders who prefer close coaching before going solo",
            "Friends or couples who want to learn together in a group",
          ]}
        />
      </CourseLayout>
    </main>
  );
}

export default BeginnerCoursePage;
