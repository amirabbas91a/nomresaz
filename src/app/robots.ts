import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/football", "/help", "/p/", "/login", "/register"],
        disallow: ["/admin", "/api", "/dashboard", "/profile", "/planner", "/tutor"],
      },
    ],
    sitemap: "https://nomresaz.cv/sitemap.xml",
  };
}
