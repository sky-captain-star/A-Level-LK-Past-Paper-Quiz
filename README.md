# Paper Practice Quiz — setup and question-writing guide

Go to https://sky-captain-star.github.io/A-Level-LK-Past-Paper-Quiz/about.html



The site automatically loads every `.json` file in the `questions/` folder. Add a new JSON file there and refresh the browser. Do not open `index.html` directly: browsers block the local file-reading request.

## Question file format

Each file contains one JSON object with a `questions` array. You can split questions into multiple files by subject, year, paper, or any arrangement you prefer. Every question object should use this structure:

```json
{
  "id": "physics-2025-q01",
  "subject": "Physics",
  "lesson": "Electricity",
  "year": 2025,
  "subtopic": "Series circuits",
  "question": "Two resistors are connected in series. Find the total resistance if $R_1=4\\,\\Omega$ and $R_2=6\\,\\Omega$.",
  "image": "images/circuit.png",
  "options": [
    {"text": "$8\\,\\Omega$"},
    {"text": "$10\\,\\Omega$"},
    {"text": "$2\\,\\Omega$"},
    {"text": "$24\\,\\Omega$"}
  ],
  "correctAnswer": 1,
  "answerImage": "images/working.png",
  "explanation": "In series, resistances add: $R=R_1+R_2=4+6=10\\,\\Omega$."
}
```

### Field reference

| Field | Required? | Meaning |
|---|---|---|
| `id` | Recommended | Unique identifier for the question |
| `subject` | Yes | Subject name |
| `lesson` | Yes | Main lesson or chapter |
| `year` | Yes | Paper/year label (number or text) |
| `subtopic` | Yes | Sub-topic within the lesson |
| `question` | Yes | Question text; LaTeX is supported |
| `image` | No | Relative path to a question image |
| `options` | Yes | Array of answer choices |
| `correctAnswer` | Yes | Zero-based option index: first option is `0`, second is `1`, etc. |
| `answerImage` | No | Image shown with the correct answer/explanation |
| `explanation` | Recommended | Explanation shown after checking |

Each option can be a simple string, or an object with `text` and optional `image`:

```json
"options": [
  {"text": "Diagram A", "image": "images/option-a.png"},
  {"text": "Diagram B", "image": "images/option-b.png"},
  {"text": "$\\frac{1}{2}$"},
  {"text": "$\\sqrt{3}$"}
]
```

**Important:** `correctAnswer` is the position in the `options` array, starting at zero. Do not put the answer text there.

## Images and diagrams
- Put images in the `images/` folder (or a subfolder such as `images/physics/`).
- Use relative paths from the project folder, for example `images/physics/q3.png`.
- PNG, JPG, GIF, SVG and browser-supported image formats can be used.
- For a diagram, the most reliable option is to create/export it as SVG or PNG and reference it with `image` or an option's `image`.
- The website renders LaTeX mathematics using MathJax, including fractions, roots, matrices, Greek letters and many standard equation environments.
- MathJax does **not** compile arbitrary LaTeX document packages or TikZ/PGF diagrams. For TikZ diagrams, compile the TikZ source to SVG/PNG first and use that image in the question. You can still show the related equations in LaTeX.

## JSON authoring tips
- Use double quotes around JSON keys and text.
- Escape a backslash as `\\` in JSON. For example, write `\\frac{1}{2}` in the JSON file to display `\frac{1}{2}`.
- Do not leave a comma after the last item in an object or array.
- Keep image files inside this project folder.
- You can validate JSON by opening it in a code editor with JSON validation, such as VS Code.

## Current features
- Filters for subject, lesson, year and sub-topic.
- Sequential or randomized question order.
- Multiple-choice answer checking, score and explanation.
- Optional question and answer images.
- LaTeX rendering in question text, choices and explanations.
- Loads and combines multiple JSON files automatically.

## Notes / possible next additions
This starter is a multiple-choice quiz. It can be extended for written answers, timed exams, marks per question, negative marking, paper sections, printable question sheets, or teacher/admin editing.
## Written questions, quiz timer & BYOK Gemini grading

### JSON structure for written questions
Keep the same top-level `{"questions": [...]}` file shape as multiple-choice questions, and set `"type": "written"` with `options` omitted or set to `[]`:

```json
{
  "id": "physics-2025-w01",
  "subject": "Physics",
  "lesson": "Electricity",
  "year": 2025,
  "subtopic": "Ohm's Law",
  "type": "written",
  "question": "State Ohm's Law and one condition for it to hold.",
  "image": "images/circuit.png",
  "maxMarks": 5,
  "rubric": "2 marks for correct statement; 1 mark for constant temperature; 2 marks for clear explanation.",
  "explanation": "Current is directly proportional to potential difference at constant temperature.",
  "answerImage": "images/working.png"
}
