import Darwin
import Foundation
import Vision

// Recognize only the known catalogue text. Do not print OCR results or upload the image.
guard CommandLine.arguments.count == 2 else {
    fputs("Expected one simulator screenshot path.\n", stderr)
    exit(2)
}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["en-US"]

let screenshot = URL(fileURLWithPath: CommandLine.arguments[1])
do {
    try VNImageRequestHandler(url: screenshot, options: [:]).perform([request])
} catch {
    fputs("Could not read the simulator screenshot.\n", stderr)
    exit(2)
}

let words = (request.results ?? [])
    .compactMap { $0.topCandidates(1).first?.string.lowercased() }
    .joined(separator: " ")
    .split { !$0.isLetter && !$0.isNumber }
    .joined(separator: " ")

let app = words.contains("statistics explorer")
let catalogue = words.contains("find the story in the numbers") || words.contains("explore the catalogue")
exit(app && catalogue ? 0 : 1)
