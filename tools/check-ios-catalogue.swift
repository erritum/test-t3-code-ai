import CoreML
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
    let stages = try request.supportedComputeStageDevices
    guard let cpu = stages[.main]?.first(where: {
        if case .cpu = $0 { return true }
        return false
    }) else {
        fputs("No CPU device is available for screenshot recognition.\n", stderr)
        exit(2)
    }
    request.setComputeDevice(cpu, for: .main)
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
print("iOS catalogue landmarks: recognizedText=\(!words.isEmpty), appTitle=\(app), catalogue=\(catalogue).")
// The workflow verifies the bundle identifier and checks that the launched
// process is alive. The stylized title is diagnostic, not an OCR requirement.
exit(catalogue ? 0 : 1)
