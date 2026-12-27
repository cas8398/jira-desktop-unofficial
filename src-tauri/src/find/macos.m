#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>

@interface JDUFindBar : NSObject <NSSearchFieldDelegate>
@property(nonatomic, weak) WKWebView *web;
@property(nonatomic, strong) NSVisualEffectView *bar;
@property(nonatomic, strong) NSSearchField *field;
@property(nonatomic, strong) NSTextField *status;
@property(nonatomic, strong) id monitor;
@property(nonatomic) NSUInteger revision;
- (BOOL)handleKey:(NSEvent *)event;
- (void)open;
- (void)close:(id)sender;
- (void)searchBackwards:(BOOL)backwards;
- (void)useFallback;
@end

@implementation JDUFindBar

- (instancetype)initWithWebView:(WKWebView *)web {
    self = [super init];
    if (!self) return nil;
    _web = web;
    _bar = [NSVisualEffectView new];
    _bar.hidden = YES;
    _bar.material = NSVisualEffectMaterialPopover;
    _bar.blendingMode = NSVisualEffectBlendingModeWithinWindow;
    _bar.translatesAutoresizingMaskIntoConstraints = NO;
    _field = [NSSearchField new];
    _field.placeholderString = @"Find in page";
    _field.delegate = self;
    _status = [NSTextField labelWithString:@""];
    NSButton *prev = [NSButton buttonWithTitle:@"↑" target:self action:@selector(previous:)];
    NSButton *next = [NSButton buttonWithTitle:@"↓" target:self action:@selector(next:)];
    NSButton *close = [NSButton buttonWithTitle:@"×" target:self action:@selector(close:)];
    prev.toolTip = @"Previous (Shift+Return)";
    next.toolTip = @"Next (Return)";
    close.toolTip = @"Close (Esc)";
    NSStackView *row = [NSStackView stackViewWithViews:@[_field, _status, prev, next, close]];
    row.orientation = NSUserInterfaceLayoutOrientationHorizontal;
    row.translatesAutoresizingMaskIntoConstraints = NO;
    [_bar addSubview:row];
    [web addSubview:_bar];
    [NSLayoutConstraint activateConstraints:@[
        [_bar.topAnchor constraintEqualToAnchor:web.topAnchor constant:8],
        [_bar.trailingAnchor constraintEqualToAnchor:web.trailingAnchor constant:-8],
        [row.topAnchor constraintEqualToAnchor:_bar.topAnchor constant:6],
        [row.bottomAnchor constraintEqualToAnchor:_bar.bottomAnchor constant:-6],
        [row.leadingAnchor constraintEqualToAnchor:_bar.leadingAnchor constant:8],
        [row.trailingAnchor constraintEqualToAnchor:_bar.trailingAnchor constant:-8],
        [_field.widthAnchor constraintEqualToConstant:210]
    ]];

    __weak JDUFindBar *weakSelf = self;
    _monitor = [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskKeyDown
        handler:^NSEvent *(NSEvent *event) {
            JDUFindBar *owner = weakSelf;
            if (!owner || !event.window || event.window != owner.web.window) return event;
            return [owner handleKey:event] ? nil : event;
        }];
    return self;
}

- (void)dealloc {
    if (_monitor) [NSEvent removeMonitor:_monitor];
}

- (BOOL)handleKey:(NSEvent *)event {
    NSEventModifierFlags flags = event.modifierFlags;
    if (flags & (NSEventModifierFlagControl | NSEventModifierFlagOption)) return NO;
    BOOL command = (flags & NSEventModifierFlagCommand) != 0;
    BOOL shift = (flags & NSEventModifierFlagShift) != 0;
    NSString *key = event.charactersIgnoringModifiers.lowercaseString;
    if (command && !shift && [key isEqualToString:@"f"]) {
        [self open];
        return YES;
    }
    if (_bar.hidden) return NO;
    if (command && shift && [key isEqualToString:@"f"]) {
        [self useFallback];
        return YES;
    }
    NSTextView *editor = (NSTextView *)_field.currentEditor;
    if ([editor hasMarkedText]) return NO;
    if (event.keyCode == 53) {
        [self close:nil];
        return YES;
    }
    BOOL enter = event.keyCode == 36 || event.keyCode == 76;
    if ((command && [key isEqualToString:@"g"]) || (enter && editor)) {
        [self searchBackwards:shift];
        return YES;
    }
    return NO;
}

- (void)open {
    if (_bar.hidden) {
        _bar.hidden = NO;
        NSUInteger revision = ++_revision;
        [_web evaluateJavaScript:@"window.dispatchEvent(new Event('jdu-native-find')); window.getSelection().toString().trim()"
            completionHandler:^(id value, NSError *error) {
                if (error || revision != self.revision || ![value isKindOfClass:NSString.class] ||
                    ![value length]) return;
                self.field.stringValue = value;
                [self.field selectText:nil];
                [self searchBackwards:NO];
            }];
    }
    [_field selectText:nil];
}

- (void)controlTextDidChange:(NSNotification *)notification {
    [self searchBackwards:NO];
}

- (void)previous:(id)sender { [self searchBackwards:YES]; }
- (void)next:(id)sender { [self searchBackwards:NO]; }

- (void)close:(id)sender {
    _field.stringValue = @"";
    [self searchBackwards:NO];
    _bar.hidden = YES;
    [_web.window makeFirstResponder:_web];
}

- (void)useFallback {
    NSData *data = [NSJSONSerialization dataWithJSONObject:@[_field.stringValue] options:0 error:nil];
    NSString *args = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    NSString *script = [NSString stringWithFormat:
        @"window.dispatchEvent(new CustomEvent('jdu-find-fallback',{detail:%@[0]}))", args];
    [self close:nil];
    [_web evaluateJavaScript:script completionHandler:nil];
}

- (void)searchBackwards:(BOOL)backwards {
    NSString *query = _field.stringValue;
    NSUInteger revision = ++_revision;
    _status.stringValue = @"";
    if (!query.length) {
        [_web evaluateJavaScript:@"window.getSelection().removeAllRanges()" completionHandler:nil];
        return;
    }

    // A normal no-match result cancels the watchdog just like a match.
    __weak JDUFindBar *weakSelf = self;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 2 * NSEC_PER_SEC),
                   dispatch_get_main_queue(), ^{
        JDUFindBar *owner = weakSelf;
        if (owner && revision == owner.revision) [owner useFallback];
    });

    // Ignore completions for text that has already changed or been cleared.
    void (^finished)(BOOL) = ^(BOOL found) {
        if (revision == self.revision) {
            self.revision++;
            self.status.stringValue = found ? @"" : @"No matches";
        }
    };
    if (@available(macOS 11.0, *)) {
        WKFindConfiguration *options = [WKFindConfiguration new];
        options.caseSensitive = NO;
        options.wraps = YES;
        options.backwards = backwards;
        [_web findString:query withConfiguration:options completionHandler:^(WKFindResult *result) {
            if (revision != self.revision) return;
            if (result) finished(result.matchFound);
            else [self useFallback];
        }];
    } else {
        // Older macOS versions still use WebKit's own search via window.find.
        NSData *data = [NSJSONSerialization dataWithJSONObject:@[query] options:0 error:nil];
        NSString *args = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
        NSString *script = [NSString stringWithFormat:@"window.find(%@[0],false,%@,true)",
            args, backwards ? @"true" : @"false"];
        [_web evaluateJavaScript:script completionHandler:^(id result, NSError *error) {
            if (revision != self.revision) return;
            if (error || ![result isKindOfClass:NSNumber.class]) [self useFallback];
            else finished([result boolValue]);
        }];
    }
}
@end

void jdu_install_find(void *view) {
    static char key;
    WKWebView *web = (__bridge WKWebView *)view;
    if (!web || objc_getAssociatedObject(web, &key)) return;
    objc_setAssociatedObject(web, &key, [[JDUFindBar alloc] initWithWebView:web],
                             OBJC_ASSOCIATION_RETAIN_NONATOMIC);
}
