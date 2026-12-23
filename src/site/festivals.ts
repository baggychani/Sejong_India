import { geoConicEqualArea, geoPath, type GeoGeometryObjects } from "d3-geo";
import entries from "../../data/content/festivals.json";
import languages from "../../data/content/languages.json";
import { religionGroups, religionPageByGroup, religionPages } from "./religions";
import states from "../../data/content/states.json" with { type: "json" };
import country from "../../data/processed/india-country.json";
import admin from "../map/adminData";
import { arrangeDial, compactDial, wideDial } from "./festivalDial";

const pictures = import.meta.glob<string>("../assets/festivals/*.webp", { eager: true, import: "default" });
const geometry = country.features[0].geometry as GeoGeometryObjects;
const draw = geoPath(geoConicEqualArea().parallels([15, 32]).rotate([-82.5, 0])
  .fitExtent([[5, 5], [115, 117]], geometry));
export const indiaShape = draw(geometry) ?? "";

// Treat the records as calendar dates. Local time zones must not move a holiday.
const day = 86400000;
const year = Number(entries[0].date.slice(0, 4));
const jan = Date.UTC(year, 0, 1);
export const days = (Date.UTC(year + 1, 0, 1) - jan) / day;
const angle = (value: number) => 360 * (value - jan) / (day * days);
export const months = Array.from({ length: 12 }, (_, i) => {
  const start = angle(Date.UTC(year, i, 1));
  const end = angle(Date.UTC(year, i + 1, 1));
  return { start, middle: (start + end) / 2 };
});

const ordered = [...entries].sort((a, b) => a.date.localeCompare(b.date));
const dates = ordered.map(item => angle(Date.parse(item.date) + day / 2));
const centres = ordered.map(item => months[new Date(item.date).getUTCMonth()].middle);
// Compact screens use a slightly larger orbit to keep the 40px touch targets apart.
const slots = arrangeDial(dates, centres, compactDial.gap);
// With more space the same touch targets need fewer degrees. Keep the same
// events on the ring at both sizes so keyboard order and focus stay stable.
const wideSlots = slots.includes(null) ? slots : arrangeDial(dates, centres, wideDial.gap);

// Some census groups, including Christians, have no dedicated article yet.
function festivalReligion(id: string) {
  const page = religionPages.find(entry => entry.id === id) ?? religionPageByGroup.get(id);
  if (page) return { id, ko: page.ko, href: "/bharat/religions/" + page.id };
  const group = religionGroups.get(id);
  if (!group || id === "not-stated" || id === "other") throw new Error("Unknown festival religion: " + id);
  return { id, ko: group.name, href: null };
}

export const festivals = ordered.map((item, index) => {
  const date = new Date(item.date);
  const region = admin.features.find(feature => feature.properties.iso_3166_2 === item.stateId)!;
  const language = languages.find(entry => entry.id === item.languageId)!;
  const names: Record<string, string | undefined> = states.find(state => state.id === item.stateId)?.names ?? {};
  const labels: Record<string, unknown> = region.properties;
  const regionNative = names[language.tag] ?? labels["name_" + language.tag];
  if (typeof regionNative !== "string" || !regionNative) throw new Error(item.id + ": missing native region name");
  const shape = region.geometry as GeoGeometryObjects;
  const when = year + "년 " + (date.getUTCMonth() + 1) + "월 " + date.getUTCDate() + "일";
  return {
    ...item, when, weekday: "일월화수목금토"[date.getUTCDay()] + "요일",
    degrees: dates[index], slot: slots[index], wideSlot: wideSlots[index],
    language, regionNative,
    religions: item.religionIds.map(festivalReligion),
    region: region.properties.name_ko, shape: draw(shape) ?? "", center: draw.centroid(shape),
    poster: pictures["../assets/festivals/" + item.id + ".webp"],
    spin: pictures["../assets/festivals/" + item.id + "-spin.webp"],
  };
});
export type Festival = typeof festivals[number];
