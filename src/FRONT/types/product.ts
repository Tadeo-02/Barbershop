import { z } from "zod";
import { ProductResponseSchema } from "../../BACK/Schemas/productsSchema";

export type Product = z.infer<typeof ProductResponseSchema>;
