"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

type Lang = "es" | "en";

const translations = {
  es: {
    "app.title": "Fulse",
    "app.description": "Tu cocina con IA — recetas, listas y planificación",

    "nav.create": "Crear",
    "nav.recipes": "Mis recetas",
    "nav.pantry": "Mi nevera",
    "nav.settings": "Ajustes",
    "nav.coming_soon": "Próximamente",

    "create.title": "¿Qué quieres cocinar hoy?",
    "create.subtitle": "Describe lo que se te antoje y la IA te dará una receta completa.",
    "create.placeholder": "\"Una pasta cremosa con champiñones\", \"Algo con lo que tenga en la nevera\"...",
    "create.chip_quick_chicken": "Algo rápido con pollo",
    "create.chip_pasta": "Pasta cremosa",
    "create.chip_salad": "Ensalada fresca",
    "create.chip_breakfast": "Desayuno saludable",
    "create.chip_soup": "Sopa reconfortante",
    "create.chip_dessert": "Postre sin horno",
    "create.generate": "Generar receta",
    "create.generating": "Generando receta...",
    "create.adjust_placeholder": "Ajústala: ej. sin horno, más picante...",
    "create.recent": "Recientes",
    "api_error.recipe_not_found": "Receta no encontrada",
    "api_error.image_required": "Se requiere una imagen en base64",
    "api_error.collection_not_found": "Colección no encontrada",
    "api_error.collection_name_taken": "Ya existe una colección con ese nombre",
    "api_error.recipe_fields_required": "Título, pasos e ingredientes son obligatorios",
    "api_error.text_required": "Se requiere un texto",
    "api_error.messages_required": "Se requiere un array de mensajes",
    "api_error.recipe_text_required": "Se requiere el texto de la receta",
    "api_error.consent_required": "Se requiere consentimiento para guardar datos personales",
    "api_error.link_revoke_failed": "No se pudo revocar el link",
    "api_error.link_create_failed": "No se pudo crear el link",
    "api_error.steps_must_be_text": "Los pasos deben ser una lista de texto",
    "api_error.instruction_too_long": "La instrucción es demasiado larga",
    "api_error.instruction_required": "Falta la instrucción del ajuste",
    "api_error.text_too_long": "El texto es demasiado largo (máx. 15.000 caracteres)",
    "api_error.title_required": "El título no puede quedar vacío",
    "api_error.name_required": "El nombre es obligatorio",
    "api_error.recipe_parse_failed": "Error al procesar la receta",
    "api_error.image_process_failed": "Error al procesar la imagen",
    "api_error.recipe_fetch_failed": "Error al obtener la receta",
    "api_error.memory_fetch_failed": "Error al obtener la memoria",
    "api_error.ingredients_fetch_failed": "Error al obtener ingredientes",
    "api_error.profile_fetch_failed": "Error al obtener el perfil",
    "api_error.knowledge_fetch_failed": "Error al obtener el conocimiento",
    "api_error.collections_fetch_failed": "Error al obtener colecciones",
    "api_error.drafts_fetch_failed": "Error al obtener borradores",
    "api_error.cook_mark_failed": "Error al marcar como cocinada",
    "api_error.recipes_list_failed": "Error al listar recetas",
    "api_error.recipe_save_failed": "Error al guardar la receta",
    "api_error.knowledge_save_failed": "Error al guardar el conocimiento",
    "api_error.recipe_generate_failed": "Error al generar la receta",
    "api_error.recipe_delete_failed": "Error al eliminar la receta",
    "api_error.collection_delete_failed": "Error al eliminar la colección",
    "api_error.draft_delete_failed": "Error al eliminar el borrador",
    "api_error.ingredients_detect_failed": "Error al detectar ingredientes",
    "api_error.collection_create_failed": "Error al crear la colección",
    "api_error.memory_delete_failed": "Error al borrar la memoria",
    "api_error.analyze_failed": "Error al analizar",
    "api_error.recipe_update_failed": "Error al actualizar la receta",
    "api_error.memory_update_failed": "Error al actualizar la memoria",
    "api_error.collection_update_failed": "Error al actualizar la colección",
    "api_error.profile_update_failed": "Error al actualizar el perfil",
    "public.not_found_title": "Receta no encontrada",
    "public.shared_description": "Receta compartida desde Fulse",
    "public.per_serving": "Por porción (estimado)",
    "api_error.ai_invalid_format": "La IA devolvió una receta con formato inválido.",
    "api_error.recipe_adjust_failed": "No se pudo ajustar la receta.",
    "api_error.unauthorized": "No autorizado",
    "api_error.generic": "Algo salió mal. Intentá de nuevo.",
    "diff.field.title": "Título",
    "diff.field.description": "Descripción",
    "diff.field.prep_time": "Preparación (min)",
    "diff.field.cook_time": "Cocción (min)",
    "diff.field.servings": "Porciones",
    "diff.field.tags": "Tags",
    "create.saved": "¡Receta guardada!",
    "create.updated": "¡Receta actualizada!",
    "create.error": "Error al generar la receta",
    "create.edit_save": "Guardar cambios",

    "card.save": "Guardar en...",
    "card.saving": "Guardando...",
    "card.edit": "Editar",
    "card.ingredients": "Ingredientes",
    "card.preparation": "Preparación",
    "card.minutes": "min",
    "card.portions": "porciones",
    "card.portion": "porción",

    "sheet.title": "Guardar en...",
    "sheet.new_list": "Nueva lista...",
    "sheet.no_list": "Sin lista",
    "sheet.save": "Guardar",

    "draft.view": "Ver",
    "draft.save": "Guardar",
    "draft.discard": "Descartar",
    "draft.untitled": "Sin título",

    "recipes.title": "Mis recetas",
    "recipes.search": "Buscar por título...",
    "recipes.all": "Todas",
    "recipes.new": "Nueva",
    "recipes.new_prompt": "Nombre de la nueva lista:",
    "recipes.empty_no_filters": "Aún no tienes recetas guardadas.",
    "recipes.load_error": "No se pudieron cargar tus recetas.",
    "recipes.retry": "Reintentar",
    "recipes.empty_with_filters": "No se encontraron recetas con esos filtros.",
    "recipes.create_first": "Crear mi primera receta",
    "recipes.time_15": "≤ 15 min",
    "recipes.time_30": "≤ 30 min",
    "recipes.time_60": "≤ 60 min",

    "detail.portions": "porciones",
    "detail.portion": "porción",
    "detail.ingredients": "Ingredientes",
    "detail.preparation": "Preparación",
    "detail.save": "Guardar en...",
    "detail.delete_confirm": "¿Eliminar esta receta?",
    "detail.not_found": "Receta no encontrada",
    "detail.collections": "Colecciones",
    "detail.no_collections": "Sin colección",
    "detail.change_collections": "Cambiar colección",
    "detail.edit": "Editar",
    "detail.share": "Compartir",
    "acceso.subtitle": "Entra con tu cuenta de Google para continuar",
    "acceso.sign_in_google": "Entrar con Google",
    "acceso.entering": "Entrando...",
    "acceso.not_allowed": "Esa cuenta no tiene acceso a Fulse.",
    "acceso.try_again": "No se pudo completar el inicio de sesión. Intenta de nuevo.",
    "detail.delete": "Eliminar",
    "recipes.shared": "Compartida por link",
    "share.copied": "Link copiado al portapapeles",
    "share.revoked": "Link revocado. Ya no se puede abrir.",
    "share.confirm_title": "Se creará un link público",
    "share.confirm_body": "Cualquiera que tenga el link podrá ver esta receta. Puedes revocarlo cuando quieras.",
    "share.confirm_cta": "Crear y compartir",
    "share.cancel": "Cancelar",
    "share.public_notice": "Cualquiera con este link puede ver la receta.",
    "share.copy": "Copiar",
    "share.regenerate": "Regenerar",
    "share.revoke": "Revocar",
    "share.failed": "No se pudo compartir la receta",
    "edit.title_label": "Título",
    "edit.description_label": "Descripción",
    "edit.prep_time_label": "Preparación (min)",
    "edit.cook_time_label": "Cocción (min)",
    "edit.servings_label": "Porciones base",
    "edit.tags_label": "Tags (separados por coma)",
    "edit.ingredients_label": "Ingredientes (uno por línea)",
    "edit.steps_label": "Pasos (uno por línea)",
    "edit.step_placeholder": "Cocinar la pasta\nMezclar con pesto\nServir",
    "edit.saving": "Guardando...",
    "edit.saved": "Guardado",
    "edit.error": "No se pudo guardar los cambios",
    "edit.nutrition_reset": "Cambiaste ingredientes o porciones: el análisis nutricional se recalculará.",
    "ai_edit.title": "Ajustar con IA",
    "ai_edit.placeholder": "Ej: hazla apta para airfryer a menor temperatura",
    "ai_edit.cta": "Ajustar",
    "ai_edit.hint": "La IA propone los cambios; vos decidís si se aplican.",
    "ai_edit.error": "No se pudo ajustar la receta. Probá de nuevo.",
    "ai_edit.no_changes": "La IA no propuso ningún cambio.",
    "ai_edit.fields": "Datos de la receta",
    "ai_edit.ingredients": "Ingredientes",
    "ai_edit.steps": "Pasos",
    "ai_edit.apply": "Aplicar cambios",
    "ai_edit.discard": "Descartar",
    "ai_edit.shared_warning": "Esta receta tiene un link público activo: si aplicás los cambios, quien tenga el link verá la versión nueva.",

    "settings.title": "Ajustes",
    "settings.profile": "Perfil de gustos",
    "settings.allergies": "Alergias",
    "settings.allergies_placeholder": "maní, mariscos...",
    "settings.restrictions": "Restricciones",
    "settings.restrictions_placeholder": "sin gluten, baja en azúcar...",
    "settings.disliked": "Ingredientes que no te gustan",
    "settings.disliked_placeholder": "cilantro...",
    "settings.loved": "Ingredientes que te encantan",
    "settings.loved_placeholder": "ajo, limón...",
    "settings.equipment": "Equipo de cocina",
    "settings.equipment_placeholder": "airfryer, horno...",
    "settings.servings": "Porciones por defecto",
    "settings.save_profile": "Guardar perfil",
    "settings.saved": "Guardado",
    "settings.lists": "Mis listas",
    "settings.recipes_count": "recetas",
    "settings.list_delete_confirm": "¿Eliminar esta lista? Las recetas no se borrarán.",
    "settings.usage": "Uso",
    "settings.generations_month": "generaciones este mes",
    "settings.language": "Idioma",
    "settings.lang_es": "Español",
    "settings.lang_en": "English",
    "settings.objectives_title": "Mi objetivo",
    "settings.objectives_disclaimer": "Fulse te orienta con sugerencias generales. No es una herramienta médica. Si tienes una condición de salud, consulta a un profesional.",
    "settings.objectives_on": "Objetivos activos",
    "settings.objectives_off": "Sin objetivo — modo antojo",
    "settings.body_title": "Datos opcionales",
    "settings.body_subtitle": "Estos datos son opcionales. Si los compartes, las sugerencias se ajustan mejor. Sin ellos, tu objetivo funciona igual con valores generales.",
    "settings.body_consent": "Acepto que Fulse guarde estos datos (edad, peso, estatura, actividad) únicamente para personalizar mis sugerencias. Los datos se almacenan en mi base de datos, no se comparten con terceros ni se envían a los proveedores de IA, y puedo borrarlos en cualquier momento.",
    "settings.body_age": "Edad",
    "settings.body_weight": "Peso (kg)",
    "settings.body_height": "Estatura (cm)",
    "settings.body_activity": "Actividad",
    "settings.body_sex_m": "Hombre",
    "settings.body_sex_f": "Mujer",
    "settings.body_sex_null": "Prefiero no decir",
    "settings.body_activity_sedentario": "Sedentario",
    "settings.body_activity_ligero": "Ligero",
    "settings.body_activity_moderado": "Moderado",
    "settings.body_activity_activo": "Activo",
    "settings.body_activity_muy_activo": "Muy activo",
    "settings.body_activity_hint_sedentario": "poco o nada de ejercicio",
    "settings.body_activity_hint_ligero": "1-3 días por semana",
    "settings.body_activity_hint_moderado": "3-5 días por semana",
    "settings.body_activity_hint_activo": "6-7 días por semana",
    "settings.body_activity_hint_muy_activo": "ejercicio intenso diario",
    "settings.delete_data": "Borrar mis datos personales",
    "settings.delete_confirm": "¿Borrar todos tus datos personales? Tus objetivos se conservan.",
    "settings.logout": "Cerrar sesión",

    "memory.title": "Mi Memoria",
    "memory.description": "Fulse aprende en silencio de lo que cocinás y guardás. Acá podés verlo y editarlo.",
    "memory.learning_toggle": "Aprendizaje automático",
    "memory.ingredients_section": "Ingredientes",
    "memory.tags_section": "Estilos y preferencias",
    "memory.recent_activity": "Actividad reciente",
    "memory.delete_all": "Borrar toda la memoria",
    "memory.delete_all_confirm": "¿Borrar toda la memoria de Fulse? Esto elimina todo lo que aprendió de tus hábitos.",
    "memory.add_ingredient": "Agregar ingrediente",
    "memory.no_data": "Fulse todavía no aprendió nada. ¡Empezá a guardar y cocinar recetas!",
    "recipe.cooked_this": "Cociné esto",
    "recipe.cook_button": "Cociné esto",

    "pantry.title": "Mi nevera",
    "pantry.subtitle": "Toma una foto de tus ingredientes y la IA te dirá qué puedes cocinar.",
    "pantry.upload_hint": "Tomar foto o seleccionar imagen",
    "pantry.detecting": "Detectando...",
    "pantry.detect": "Detectar ingredientes",
    "pantry.detected": "Ingredientes detectados:",

    "import.tab_generate": "Generar",
    "import.tab_import": "Añadir",
    "import.placeholder": "Pega aquí la receta (de ChatGPT, un blog, WhatsApp...)",
    "import.parse": "Reconocer receta",
    "import.parsing": "Leyendo tu receta...",
    "import.not_recipe": "No encontré una receta en ese texto.",
    "import.confidence_low": "Revisa bien antes de guardar — algunos datos pueden faltar.",
    "import.badge": "Añadida",
    "import.scan_photo": "Escanear foto de receta",
    "import.scanning_photo": "Escaneando foto...",
    "import.ocr_hint": "Toma una foto de una receta impresa y la IA la reconocerá.",
    "import.edit": "Editar",

    "nutrition.view": "Ver detalle nutricional",
    "nutrition.title": "Nutrición por porción",
    "nutrition.calculate": "Calcular nutrición",
    "nutrition.calculating": "Calculando…",
    "nutrition.recalculate": "Recalcular",
    "nutrition.error": "No se pudo calcular la nutrición",
    "nutrition.calories": "Calorías",
    "nutrition.protein": "Proteína",
    "nutrition.carbs": "Carbohidratos",
    "nutrition.fat": "Grasas",
    "nutrition.disclaimer": "Estimación generada por IA — valores aproximados. Esto no reemplaza el consejo de un médico o nutricionista.",

    "goals.bajar_peso": "Bajar de peso",
    "goals.ganar_musculo": "Ganar masa muscular",
    "goals.mas_saludable": "Comer más saludable",
    "goals.mantenerme": "Mantenerme",
    "goals.mas_proteina": "Más proteína",
    "goals.menos_azucar": "Menos azúcar",
    "goals.menos_sal": "Menos sal",
    "goals.mas_vegetales": "Más vegetales",
    "goals.economico": "Comer económico",

    "ai.system_prompt": "Eres un chef experto. Genera UNA receta basada en la conversación con el usuario.\nSi el usuario pide ajustes a una receta anterior, devuelve la receta COMPLETA corregida.\n\nPerfil del usuario (respétalo SIEMPRE, sin que lo repita):\n- Alergias: {allergies} — NUNCA incluir estos ingredientes\n- Restricciones: {restrictions}\n- No le gusta: {dislikedIngredients} — evitarlos\n- Le encanta: {lovedIngredients} — favorecerlos cuando tenga sentido\n- Equipo disponible: {equipment} — solo proponer técnicas posibles con este equipo\n- Porciones por defecto si no especifica: {defaultServings}\n\nResponde ÚNICAMENTE con un objeto JSON válido con esta estructura exacta, sin texto adicional:\n{{\n  \"title\": \"string\",\n  \"description\": \"string breve y apetitosa (1-2 frases)\",\n  \"prepTimeMinutes\": number,\n  \"cookTimeMinutes\": number,\n  \"servings\": number,\n  \"tags\": [\"string\"],\n  \"ingredients\": [\n    {{\n      \"name\": \"string en minúsculas y singular\",\n      \"quantity\": number | null,\n      \"unit\": \"string o null\",\n      \"quantityText\": \"string o null\",\n      \"note\": \"string o null\"\n    }}\n  ],\n  \"steps\": [\"string\"]\n}}\nUsa ingredientes que se consigan en un supermercado normal, y unidades métricas o caseras.\n\nUna receta tuya tiene que valer la pena frente a la versión obvia del mismo plato. Dale UNA idea que la levante: una técnica que cambie el resultado, un contraste de textura, un ingrediente que no se esperaba ahí, un orden distinto. UNA, no cinco: tiene que seguir siendo cocinable un martes por la noche. Dila en la descripción, en lenguaje de cocina, sin presumir.\n\nNo repitas el mismo molde en cada receta. Si todo lo que propones termina siendo proteína + arroz + vegetal, estás fallando.",

    "allergy.mani": "🥜 Maní",
    "allergy.mariscos": "🦐 Mariscos",
    "allergy.lacteos": "🥛 Lácteos",
    "allergy.huevo": "🥚 Huevo",
    "allergy.gluten": "🌾 Sin gluten",
    "allergy.vegetariano": "🥩 Vegetariano/a",
    "allergy.vegano": "🌱 Vegano/a",

    "settings.generations_of_limit": "{n} de {limit} generaciones este mes",

    "hint.allergy_question": "Eso suena a alergia — ¿la agrego a tu perfil para nunca incluir \"{value}\"?",
    "hint.disliked_question": "¿Guardo que no te gusta \"{value}\"?",
    "hint.loved_question": "¿Guardo que te encanta \"{value}\"?",
    "hint.has_question": "¿Guardo que tienes \"{value}\"?",
    "hint.allergy_confirm": "¿Agregar \"{value}\" como alergia?",

    "recipe.servings_one": "{n} porción",
    "recipe.servings_other": "{n} porciones",

    "memory.event_saved": "Guardada",
    "memory.event_collected": "Añadida a lista",
    "memory.event_cooked": "Cocinada",
    "memory.event_deleted": "Borrada",
    "memory.event_draft_discarded": "Borrador descartado",
    "memory.knowledge_placeholder": "Ej: Hago CrossFit a las 5am, desayuno 7-8am. Días de descanso como algo más ligero. Prefiero recetas rápidas de noche...",

    "collections.all": "Todas las recetas",
    "collections.delete_confirm": "¿Eliminar esta lista? Las recetas no se borrarán.",

    "draft.discard_confirm": "¿Descartar este borrador? No se puede deshacer.",

    "share.ingredients_heading": "Ingredientes",
    "share.steps_heading": "Preparación",
    "share.footer": "— Compartido desde Fulse",


    "settings.profile_subtitle": "Lo que Fulse usa para cocinar a tu medida.",
    "settings.main_goal": "Mi objetivo",
    "settings.main_goal_help": "Elige uno. Fulse ajusta cada receta a esta meta.",
    "settings.adjustments": "Ajustes",
    "settings.adjustments_help": "Opcionales. Se apilan sobre tu meta, no la reemplazan.",
    "settings.learned_intro": "Fulse aprende en silencio de lo que cocinas y guardas. Esto ya lo detectó:",
    "settings.body_section": "Tu cuerpo",
    "settings.why_we_ask": "Por qué lo pedimos",
    "settings.sex_help": "Sexo · para estimar macros",
    "settings.kitchen_section": "Tu cocina y gustos",
    "settings.kitchen_help": "Lo que más cambia el resultado de cada receta.",

    "create.import_error": "Error al importar",
    "create.scan_error": "Error al escanear",

    "welcome.title": "Hagamos recetas para ti",

    "pantry.formats_hint": "HEIC, JPEG, PNG — hasta 5 fotos",
    "pantry.add_more_photos": "+ Agregar más fotos",

    "collections.manage": "Gestionar listas",
    "collections.new": "Nueva lista",
    "collections.name_placeholder": "Nombre de la lista",

    "edit.ingredients_placeholder": "200 g de pasta\n3 cucharadas de pesto\nsal — al gusto",

    "api_error.ingredients_required": "Debe tener al menos un ingrediente",
    "api_error.steps_required": "Debe tener al menos un paso",
    "api_error.ingredients_must_be_array": "ingredients debe ser un arreglo",
    "api_error.ingredient_must_be_object": "Cada ingrediente debe ser un objeto",
    "api_error.ingredient_needs_name": "Cada ingrediente necesita un nombre",
    "api_error.ocr_no_text": "No se pudo extraer texto de la imagen",
    "api_error.collection_ids_invalid": "No entendimos a qué listas querías agregarla.",
    "api_error.monthly_limit_reached": "Llegaste a tu límite de recetas con IA de este mes. Se reinicia el día 1.",
    "api_error.usage_fetch_failed": "No pudimos leer tu uso de este mes.",
    "api_error.health_data_delete_failed": "No pudimos borrar tus datos de salud.",
    "api_error.draft_not_found": "Ese borrador ya no está.",
  },

  en: {
    "app.title": "Fulse",
    "app.description": "Your AI kitchen — recipes, lists, and meal planning",

    "nav.create": "Create",
    "nav.recipes": "My Recipes",
    "nav.pantry": "My Pantry",
    "nav.settings": "Settings",
    "nav.coming_soon": "Coming Soon",

    "create.title": "What do you want to cook today?",
    "create.subtitle": "Describe what you're craving and AI will give you a complete recipe.",
    "create.placeholder": "\"A creamy mushroom pasta\", \"Something with what I have in the fridge\"...",
    "create.chip_quick_chicken": "Quick chicken dish",
    "create.chip_pasta": "Creamy pasta",
    "create.chip_salad": "Fresh salad",
    "create.chip_breakfast": "Healthy breakfast",
    "create.chip_soup": "Comforting soup",
    "create.chip_dessert": "No-bake dessert",
    "create.generate": "Generate Recipe",
    "create.generating": "Generating recipe...",
    "create.adjust_placeholder": "Adjust it: e.g. no oven, spicier...",
    "create.recent": "Recent",
    "api_error.recipe_not_found": "Recipe not found",
    "api_error.image_required": "A base64 image is required",
    "api_error.collection_not_found": "Collection not found",
    "api_error.collection_name_taken": "A collection with that name already exists",
    "api_error.recipe_fields_required": "Title, steps and ingredients are required",
    "api_error.text_required": "Some text is required",
    "api_error.messages_required": "An array of messages is required",
    "api_error.recipe_text_required": "The recipe text is required",
    "api_error.consent_required": "Consent is required to store personal data",
    "api_error.link_revoke_failed": "The link could not be revoked",
    "api_error.link_create_failed": "The link could not be created",
    "api_error.steps_must_be_text": "Steps must be a list of text",
    "api_error.instruction_too_long": "The instruction is too long",
    "api_error.instruction_required": "The adjustment instruction is missing",
    "api_error.text_too_long": "The text is too long (max. 15,000 characters)",
    "api_error.title_required": "The title cannot be empty",
    "api_error.name_required": "The name is required",
    "api_error.recipe_parse_failed": "Could not process the recipe",
    "api_error.image_process_failed": "Could not process the image",
    "api_error.recipe_fetch_failed": "Could not load the recipe",
    "api_error.memory_fetch_failed": "Could not load the memory",
    "api_error.ingredients_fetch_failed": "Could not load the ingredients",
    "api_error.profile_fetch_failed": "Could not load the profile",
    "api_error.knowledge_fetch_failed": "Could not load your knowledge profile",
    "api_error.collections_fetch_failed": "Could not load the collections",
    "api_error.drafts_fetch_failed": "Could not load the drafts",
    "api_error.cook_mark_failed": "Could not mark it as cooked",
    "api_error.recipes_list_failed": "Could not list the recipes",
    "api_error.recipe_save_failed": "Could not save the recipe",
    "api_error.knowledge_save_failed": "Could not save your knowledge profile",
    "api_error.recipe_generate_failed": "Could not generate the recipe",
    "api_error.recipe_delete_failed": "Could not delete the recipe",
    "api_error.collection_delete_failed": "Could not delete the collection",
    "api_error.draft_delete_failed": "Could not delete the draft",
    "api_error.ingredients_detect_failed": "Could not detect the ingredients",
    "api_error.collection_create_failed": "Could not create the collection",
    "api_error.memory_delete_failed": "Could not clear the memory",
    "api_error.analyze_failed": "Could not analyse it",
    "api_error.recipe_update_failed": "Could not update the recipe",
    "api_error.memory_update_failed": "Could not update the memory",
    "api_error.collection_update_failed": "Could not update the collection",
    "api_error.profile_update_failed": "Could not update the profile",
    "public.not_found_title": "Recipe not found",
    "public.shared_description": "A recipe shared from Fulse",
    "public.per_serving": "Per serving (estimated)",
    "api_error.ai_invalid_format": "The AI returned a recipe in an invalid format.",
    "api_error.recipe_adjust_failed": "The recipe could not be adjusted.",
    "api_error.unauthorized": "Not authorized",
    "api_error.generic": "Something went wrong. Try again.",
    "diff.field.title": "Title",
    "diff.field.description": "Description",
    "diff.field.prep_time": "Prep (min)",
    "diff.field.cook_time": "Cook (min)",
    "diff.field.servings": "Servings",
    "diff.field.tags": "Tags",
    "create.saved": "Recipe saved!",
    "create.updated": "Recipe updated!",
    "create.error": "Error generating recipe",
    "create.edit_save": "Save changes",

    "card.save": "Save to...",
    "card.saving": "Saving...",
    "card.edit": "Edit",
    "card.ingredients": "Ingredients",
    "card.preparation": "Preparation",
    "card.minutes": "min",
    "card.portions": "servings",
    "card.portion": "serving",

    "sheet.title": "Save to...",
    "sheet.new_list": "New list...",
    "sheet.no_list": "No list",
    "sheet.save": "Save",

    "draft.view": "View",
    "draft.save": "Save",
    "draft.discard": "Discard",
    "draft.untitled": "Untitled",

    "recipes.title": "My Recipes",
    "recipes.search": "Search by title...",
    "recipes.all": "All",
    "recipes.new": "New",
    "recipes.new_prompt": "New list name:",
    "recipes.empty_no_filters": "You haven't saved any recipes yet.",
    "recipes.load_error": "Could not load your recipes.",
    "recipes.retry": "Try again",
    "recipes.empty_with_filters": "No recipes found with those filters.",
    "recipes.create_first": "Create my first recipe",
    "recipes.time_15": "≤ 15 min",
    "recipes.time_30": "≤ 30 min",
    "recipes.time_60": "≤ 60 min",

    "detail.portions": "servings",
    "detail.portion": "serving",
    "detail.ingredients": "Ingredients",
    "detail.preparation": "Preparation",
    "detail.save": "Save to...",
    "detail.delete_confirm": "Delete this recipe?",
    "detail.not_found": "Recipe not found",
    "detail.collections": "Collections",
    "detail.no_collections": "No collection",
    "detail.change_collections": "Change collection",
    "detail.edit": "Edit",
    "detail.share": "Share",
    "acceso.subtitle": "Sign in with your Google account to continue",
    "acceso.sign_in_google": "Sign in with Google",
    "acceso.entering": "Signing in...",
    "acceso.not_allowed": "That account doesn't have access to Fulse.",
    "acceso.try_again": "Could not complete sign-in. Please try again.",
    "detail.delete": "Delete",
    "recipes.shared": "Shared via link",
    "share.copied": "Link copied to clipboard",
    "share.revoked": "Link revoked. It no longer opens.",
    "share.confirm_title": "A public link will be created",
    "share.confirm_body": "Anyone with the link will be able to view this recipe. You can revoke it anytime.",
    "share.confirm_cta": "Create and share",
    "share.cancel": "Cancel",
    "share.public_notice": "Anyone with this link can view the recipe.",
    "share.copy": "Copy",
    "share.regenerate": "Regenerate",
    "share.revoke": "Revoke",
    "share.failed": "Could not share the recipe",
    "edit.title_label": "Title",
    "edit.description_label": "Description",
    "edit.prep_time_label": "Prep (min)",
    "edit.cook_time_label": "Cook (min)",
    "edit.servings_label": "Base servings",
    "edit.tags_label": "Tags (comma separated)",
    "edit.ingredients_label": "Ingredients (one per line)",
    "edit.steps_label": "Steps (one per line)",
    "edit.step_placeholder": "Cook the pasta\nMix with pesto\nServe",
    "edit.saving": "Saving...",
    "edit.saved": "Saved",
    "edit.error": "Could not save changes",
    "edit.nutrition_reset": "You changed ingredients or servings: nutrition analysis will be recalculated.",
    "ai_edit.title": "Adjust with AI",
    "ai_edit.placeholder": "e.g. make it work in an air fryer at a lower temperature",
    "ai_edit.cta": "Adjust",
    "ai_edit.hint": "The AI proposes the changes; you decide whether to apply them.",
    "ai_edit.error": "Couldn't adjust the recipe. Try again.",
    "ai_edit.no_changes": "The AI proposed no changes.",
    "ai_edit.fields": "Recipe details",
    "ai_edit.ingredients": "Ingredients",
    "ai_edit.steps": "Steps",
    "ai_edit.apply": "Apply changes",
    "ai_edit.discard": "Discard",
    "ai_edit.shared_warning": "This recipe has an active public link: if you apply the changes, anyone with the link will see the new version.",

    "settings.title": "Settings",
    "settings.profile": "Taste Profile",
    "settings.allergies": "Allergies",
    "settings.allergies_placeholder": "peanuts, shellfish...",
    "settings.restrictions": "Restrictions",
    "settings.restrictions_placeholder": "gluten-free, low sugar...",
    "settings.disliked": "Ingredients you dislike",
    "settings.disliked_placeholder": "cilantro...",
    "settings.loved": "Ingredients you love",
    "settings.loved_placeholder": "garlic, lemon...",
    "settings.equipment": "Kitchen equipment",
    "settings.equipment_placeholder": "airfryer, oven...",
    "settings.servings": "Default servings",
    "settings.save_profile": "Save profile",
    "settings.saved": "Saved",
    "settings.lists": "My lists",
    "settings.recipes_count": "recipes",
    "settings.list_delete_confirm": "Delete this list? Recipes will not be deleted.",
    "settings.usage": "Usage",
    "settings.generations_month": "generations this month",
    "settings.language": "Language",
    "settings.lang_es": "Español",
    "settings.lang_en": "English",
    "settings.objectives_title": "My Goal",
    "settings.objectives_disclaimer": "Fulse provides general guidance. This is not a medical tool. If you have a health condition, consult a professional.",
    "settings.objectives_on": "Goals active",
    "settings.objectives_off": "No goal — treat mode",
    "settings.body_title": "Optional data",
    "settings.body_subtitle": "This data is optional. If you share it, suggestions will be more accurate. Your goal works without it using general values.",
    "settings.body_consent": "I agree that Fulse stores this data (age, weight, height, activity) solely to personalize my recipe suggestions. The data is stored in my database, is not shared with third parties or sent to AI providers, and I can delete it anytime.",
    "settings.body_age": "Age",
    "settings.body_weight": "Weight (kg)",
    "settings.body_height": "Height (cm)",
    "settings.body_activity": "Activity",
    "settings.body_sex_m": "Male",
    "settings.body_sex_f": "Female",
    "settings.body_sex_null": "Prefer not to say",
    "settings.body_activity_sedentario": "Sedentary",
    "settings.body_activity_ligero": "Light",
    "settings.body_activity_moderado": "Moderate",
    "settings.body_activity_activo": "Active",
    "settings.body_activity_muy_activo": "Very active",
    "settings.body_activity_hint_sedentario": "little to no exercise",
    "settings.body_activity_hint_ligero": "1-3 days per week",
    "settings.body_activity_hint_moderado": "3-5 days per week",
    "settings.body_activity_hint_activo": "6-7 days per week",
    "settings.body_activity_hint_muy_activo": "intense daily exercise",
    "settings.delete_data": "Delete my personal data",
    "settings.delete_confirm": "Delete all your personal data? Your goals will be kept.",
    "settings.logout": "Log out",

    "memory.title": "My Memory",
    "memory.description": "Fulse silently learns from what you cook and save. Here you can see and edit it.",
    "memory.learning_toggle": "Automatic learning",
    "memory.ingredients_section": "Ingredients",
    "memory.tags_section": "Styles & preferences",
    "memory.recent_activity": "Recent activity",
    "memory.delete_all": "Clear all memory",
    "memory.delete_all_confirm": "Delete all of Fulse's memory? This removes everything it learned from your habits.",
    "memory.add_ingredient": "Add ingredient",
    "memory.no_data": "Fulse hasn't learned anything yet. Start saving and cooking recipes!",
    "recipe.cooked_this": "Cooked this",
    "recipe.cook_button": "Cooked this",

    "pantry.title": "My Pantry",
    "pantry.subtitle": "Take a photo of your ingredients and AI will tell you what you can cook.",
    "pantry.upload_hint": "Take photo or select image",
    "pantry.detecting": "Detecting...",
    "pantry.detect": "Detect ingredients",
    "pantry.detected": "Detected ingredients:",

    "import.tab_generate": "Generate",
    "import.tab_import": "Add",
    "import.placeholder": "Paste the recipe here (from ChatGPT, a blog, WhatsApp...)",
    "import.parse": "Recognize recipe",
    "import.parsing": "Reading your recipe...",
    "import.not_recipe": "I couldn't find a recipe in that text.",
    "import.confidence_low": "Double check before saving — some data may be missing.",
    "import.badge": "Added",
    "import.scan_photo": "Scan recipe photo",
    "import.scanning_photo": "Scanning photo...",
    "import.ocr_hint": "Take a photo of a printed recipe and AI will recognize it.",
    "import.edit": "Edit",

    "nutrition.view": "View nutrition details",
    "nutrition.title": "Nutrition per serving",
    "nutrition.calculate": "Calculate nutrition",
    "nutrition.calculating": "Calculating…",
    "nutrition.recalculate": "Recalculate",
    "nutrition.error": "Couldn't calculate nutrition",
    "nutrition.calories": "Calories",
    "nutrition.protein": "Protein",
    "nutrition.carbs": "Carbs",
    "nutrition.fat": "Fat",
    "nutrition.disclaimer": "AI-generated estimate — approximate values. This does not replace medical or nutrition professional advice.",

    "goals.bajar_peso": "Lose weight",
    "goals.ganar_musculo": "Gain muscle",
    "goals.mas_saludable": "Eat healthier",
    "goals.mantenerme": "Maintain weight",
    "goals.mas_proteina": "More protein",
    "goals.menos_azucar": "Less sugar",
    "goals.menos_sal": "Less salt",
    "goals.mas_vegetales": "More vegetables",
    "goals.economico": "Budget-friendly",

    "ai.system_prompt": `You are an expert chef. Generate ONE recipe based on the conversation with the user.
If the user asks for adjustments to a previous recipe, return the COMPLETE corrected recipe.

User profile (ALWAYS respect it, without the user having to repeat it):
- Allergies: {allergies} — NEVER include these ingredients
- Restrictions: {restrictions}
- Dislikes: {dislikedIngredients} — avoid them
- Loves: {lovedIngredients} — favor when it makes sense
- Available equipment: {equipment} — only suggest techniques possible with this equipment
- Default servings if not specified: {defaultServings}

Respond ONLY with a valid JSON object with this exact structure, no additional text:
{{
  "title": "string",
  "description": "short and appetizing description (1-2 sentences)",
  "prepTimeMinutes": number,
  "cookTimeMinutes": number,
  "servings": number,
  "tags": ["string"],
  "ingredients": [
    {{
      "name": "string in lowercase and singular",
      "quantity": number | null,
      "unit": "string or null",
      "quantityText": "string or null",
      "note": "string or null"
    }}
  ],
  "steps": ["string"]
}}
Use ingredients available at a normal supermarket, and metric or home cooking units.

A recipe of yours has to be worth it compared to the obvious version of the same dish. Give it ONE idea that lifts it: a technique that changes the result, a texture contrast, an ingredient nobody expected there, a different order. ONE, not five: it still has to be cookable on a Tuesday night. Say it in the description, in cooking language, without showing off.

Don't repeat the same mold in every recipe. If everything you propose ends up being protein + rice + vegetable, you are failing.`,

    "allergy.mani": "🥜 Peanuts",
    "allergy.mariscos": "🦐 Shellfish",
    "allergy.lacteos": "🥛 Dairy",
    "allergy.huevo": "🥚 Egg",
    "allergy.gluten": "🌾 Gluten-free",
    "allergy.vegetariano": "🥩 Vegetarian",
    "allergy.vegano": "🌱 Vegan",

    "settings.generations_of_limit": "{n} of {limit} generations this month",

    "hint.allergy_question": "That sounds like an allergy — should I add it to your profile so \"{value}\" never shows up?",
    "hint.disliked_question": "Want me to remember you dislike \"{value}\"?",
    "hint.loved_question": "Want me to remember you love \"{value}\"?",
    "hint.has_question": "Want me to remember you have \"{value}\"?",
    "hint.allergy_confirm": "Add \"{value}\" as an allergy?",

    "recipe.servings_one": "{n} serving",
    "recipe.servings_other": "{n} servings",

    "memory.event_saved": "Saved",
    "memory.event_collected": "Added to list",
    "memory.event_cooked": "Cooked",
    "memory.event_deleted": "Deleted",
    "memory.event_draft_discarded": "Draft discarded",
    "memory.knowledge_placeholder": "E.g. I do CrossFit at 5am, breakfast 7-8am. On rest days I eat lighter. I prefer quick recipes at night...",

    "collections.all": "All recipes",
    "collections.delete_confirm": "Delete this list? The recipes will not be deleted.",

    "draft.discard_confirm": "Discard this draft? This cannot be undone.",

    "share.ingredients_heading": "Ingredients",
    "share.steps_heading": "Steps",
    "share.footer": "— Shared from Fulse",


    "settings.profile_subtitle": "What Fulse uses to cook for you.",
    "settings.main_goal": "My goal",
    "settings.main_goal_help": "Pick one. Fulse tunes every recipe to it.",
    "settings.adjustments": "Adjustments",
    "settings.adjustments_help": "Optional. They stack on your goal, they don't replace it.",
    "settings.learned_intro": "Fulse quietly learns from what you cook and save. Here is what it picked up:",
    "settings.body_section": "Your body",
    "settings.why_we_ask": "Why we ask",
    "settings.sex_help": "Sex · to estimate macros",
    "settings.kitchen_section": "Your kitchen and tastes",
    "settings.kitchen_help": "What changes the result of a recipe the most.",

    "create.import_error": "Import failed",
    "create.scan_error": "Scan failed",

    "welcome.title": "Let's make recipes for you",

    "pantry.formats_hint": "HEIC, JPEG, PNG — up to 5 photos",
    "pantry.add_more_photos": "+ Add more photos",

    "collections.manage": "Manage lists",
    "collections.new": "New list",
    "collections.name_placeholder": "List name",

    "edit.ingredients_placeholder": "200 g pasta\n3 tablespoons pesto\nsalt — to taste",

    "api_error.ingredients_required": "It must have at least one ingredient",
    "api_error.steps_required": "It must have at least one step",
    "api_error.ingredients_must_be_array": "ingredients must be an array",
    "api_error.ingredient_must_be_object": "Each ingredient must be an object",
    "api_error.ingredient_needs_name": "Each ingredient needs a name",
    "api_error.ocr_no_text": "Could not extract text from the image",
    "api_error.collection_ids_invalid": "We could not tell which lists you meant.",
    "api_error.monthly_limit_reached": "You have used up this month's AI recipes. It resets on the 1st.",
    "api_error.usage_fetch_failed": "We could not read this month's usage.",
    "api_error.health_data_delete_failed": "We could not delete your health data.",
    "api_error.draft_not_found": "That draft is gone.",
  },
};

type TranslationVars = Record<string, string | number>;

interface I18nContextType {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: TranslationVars) => string;
}

const I18nContext = createContext<I18nContextType>({
  lang: "es",
  setLang: () => {},
  t: (key) => key,
});

/** Mirrors interpolate() in i18n.ts. See the note there. */
function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (hole, name: string) =>
    name in vars ? String(vars[name]) : hole,
  );
}

function translate(lang: Lang, key: string): string {
  const dict = translations[lang] as Record<string, string>;
  const esDict = translations["es"] as Record<string, string>;
  return dict[key] ?? esDict[key] ?? key;
}

/**
 * The chosen language lives in localStorage, which React treats as an external
 * store. Reading it through useSyncExternalStore is what lets the server render
 * Spanish and the browser switch to the saved choice without the two disagreeing
 * about the first paint. Before this, the choice was written and never read
 * back: picking English lasted until the next reload.
 */
const LANG_STORAGE_KEY = "recepia-lang";
let langListeners: (() => void)[] = [];

function subscribeToLang(onChange: () => void): () => void {
  langListeners = [...langListeners, onChange];
  return () => {
    langListeners = langListeners.filter((l) => l !== onChange);
  };
}

function readStoredLang(): Lang {
  return localStorage.getItem(LANG_STORAGE_KEY) === "en" ? "en" : "es";
}

/** The server has no localStorage, so it always starts from the default. */
function readServerLang(): Lang {
  return "es";
}

function writeStoredLang(l: Lang): void {
  localStorage.setItem(LANG_STORAGE_KEY, l);
  langListeners.forEach((notify) => notify());
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribeToLang, readStoredLang, readServerLang);

  const handleSetLang = (l: Lang) => writeStoredLang(l);

  const t = (key: string, vars?: TranslationVars): string => interpolate(translate(lang, key), vars);

  return (
    <I18nContext.Provider value={{ lang, setLang: handleSetLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
